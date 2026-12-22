import { describe, expect, it } from 'vitest';
import type { IClock } from '../../application/clock/clock.js';
import { CircuitBreaker } from './circuit-breaker.js';
import { CircuitOpenException } from './circuit-breaker.js';
import { RetryPolicy } from '../messaging/retry-policy.js';

/** Advanceable fake clock local to this spec, following the repo convention of no fake timers. */
class AdvanceableClock implements IClock {
  private currentMs: number;

  constructor(startMs: number) {
    this.currentMs = startMs;
  }

  now(): Date {
    return new Date(this.currentMs);
  }

  advanceBy(milliseconds: number): void {
    this.currentMs += milliseconds;
  }
}

const BASE_MS = 1_700_000_000_000;

function failingWork(calls: { count: number }): () => Promise<string> {
  return async () => {
    calls.count += 1;
    throw new Error('boom');
  };
}

/** A gate that keeps a call pending until `release()` is invoked. */
function gate(): { wait: () => Promise<void>; release: () => void } {
  let release: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait: () => promise, release: () => release?.() };
}

function buildBreaker(
  clock: IClock,
  overrides: Partial<{ failureThreshold: number; windowMs: number; cooldownMs: number }> = {},
): CircuitBreaker {
  return new CircuitBreaker({
    failureThreshold: overrides.failureThreshold ?? 2,
    windowMs: overrides.windowMs ?? 1_000,
    cooldownMs: overrides.cooldownMs ?? 5_000,
    clock,
  });
}

describe('CircuitBreaker option validation', () => {
  const valid = { failureThreshold: 2, windowMs: 1_000, cooldownMs: 5_000, clock: new AdvanceableClock(BASE_MS) };

  it('rejects a non-integer or zero failureThreshold', () => {
    expect(() => new CircuitBreaker({ ...valid, failureThreshold: 0 })).toThrowError(
      'CircuitBreaker requires failureThreshold to be an integer >= 1',
    );
    expect(() => new CircuitBreaker({ ...valid, failureThreshold: 1.5 })).toThrowError(
      'CircuitBreaker requires failureThreshold to be an integer >= 1',
    );
  });

  it('rejects a non-positive windowMs', () => {
    expect(() => new CircuitBreaker({ ...valid, windowMs: 0 })).toThrowError(
      'CircuitBreaker requires windowMs to be a number > 0',
    );
    expect(() => new CircuitBreaker({ ...valid, windowMs: -100 })).toThrowError(
      'CircuitBreaker requires windowMs to be a number > 0',
    );
  });

  it('rejects a non-positive cooldownMs', () => {
    expect(() => new CircuitBreaker({ ...valid, cooldownMs: 0 })).toThrowError(
      'CircuitBreaker requires cooldownMs to be a number > 0',
    );
  });

  it('rejects a clock that does not provide now()', () => {
    expect(
      () => new CircuitBreaker({ ...valid, clock: {} as IClock }),
    ).toThrowError('CircuitBreaker requires clock to provide now()');
  });
});

describe('CircuitBreaker closed state', () => {
  it('opens when failures inside the window reach the threshold and rejects further calls', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };

    expect(breaker.state).toBe('closed');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('closed');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');

    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    await expect(breaker.execute(failingWork(calls))).rejects.toMatchObject({ code: 'CIRCUIT_OPEN' });
    expect(calls.count).toBe(2);
  });

  it('stops counting failures once they age out of the window', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { failureThreshold: 3 });

    await expect(breaker.execute(failingWork({ count: 0 }))).rejects.toThrow('boom');
    clock.advanceBy(1_000); // the first failure ages out of the 1s window
    await expect(breaker.execute(failingWork({ count: 0 }))).rejects.toThrow('boom');
    clock.advanceBy(1_000); // the second failure ages out too
    await expect(breaker.execute(failingWork({ count: 0 }))).rejects.toThrow('boom');

    expect(breaker.state).toBe('closed');
  });

  it('keeps counting successes within the window: a success does not clear the failure log', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { failureThreshold: 2 });

    await expect(breaker.execute(failingWork({ count: 0 }))).rejects.toThrow('boom');
    await breaker.execute(async () => 'ok');
    await expect(breaker.execute(failingWork({ count: 0 }))).rejects.toThrow('boom');

    expect(breaker.state).toBe('open');
  });

  it('counts work that throws synchronously as a failure', async () => {
    const breaker = buildBreaker(new AdvanceableClock(BASE_MS));
    const work = (): Promise<string> => {
      throw new Error('sync boom');
    };

    await expect(breaker.execute(work)).rejects.toThrow('sync boom');
    expect(breaker.state).toBe('closed');
    await expect(breaker.execute(work)).rejects.toThrow('sync boom');
    expect(breaker.state).toBe('open');
  });

  it('resolves successful calls without changing the state', async () => {
    const breaker = buildBreaker(new AdvanceableClock(BASE_MS));
    await expect(breaker.execute(async () => 'ok')).resolves.toBe('ok');
    expect(breaker.state).toBe('closed');
  });
});

describe('CircuitBreaker open state and cool-down', () => {
  async function tripOpen(breaker: CircuitBreaker, calls: { count: number }): Promise<void> {
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
  }

  it('rejects calls while open without invoking work', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await tripOpen(breaker, calls);

    clock.advanceBy(4_999); // still inside the 5s cool-down
    const rejection = breaker.execute(failingWork(calls));
    await expect(rejection).rejects.toThrow(CircuitOpenException);
    await expect(rejection).rejects.toMatchObject({
      code: 'CIRCUIT_OPEN',
      message: 'Circuit breaker is open; calls are rejected until the cool-down elapses',
    });
    expect(calls.count).toBe(2);
    expect(breaker.state).toBe('open');
  });

  it('allows the half-open probe exactly when the cool-down has elapsed', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await tripOpen(breaker, calls);

    clock.advanceBy(4_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);

    clock.advanceBy(1); // exactly cooldownMs since opening
    await expect(breaker.execute(async () => {
      calls.count += 1;
      return 'probe ok';
    })).resolves.toBe('probe ok');
    expect(calls.count).toBe(3);
  });

  it('closes on a half-open probe success and resets the failure log', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { failureThreshold: 2 });
    const calls = { count: 0 };
    await tripOpen(breaker, calls);

    clock.advanceBy(5_000);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');

    // One failure after closing does not re-open: the failure log was reset.
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('closed');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
  });

  it('re-opens on a half-open probe failure and restarts the cool-down', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await tripOpen(breaker, calls);

    clock.advanceBy(5_000);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');

    // The cool-down restarted when the probe failed: a call right away is rejected.
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    expect(calls.count).toBe(3);

    clock.advanceBy(4_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    clock.advanceBy(1);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });

  it('re-opens and releases the probe guard when the probe throws synchronously', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    await tripOpen(breaker, { count: 0 });

    clock.advanceBy(5_000);
    await expect(
      breaker.execute((): Promise<string> => {
        throw new Error('sync boom');
      }),
    ).rejects.toThrow('sync boom');
    expect(breaker.state).toBe('open');

    clock.advanceBy(5_000);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });

  it('allows only one probe while a probe is in flight', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await tripOpen(breaker, calls);
    clock.advanceBy(5_000);

    let release: (() => void) | undefined;
    const pendingProbe = breaker.execute(async () => {
      calls.count += 1;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return 'probe ok';
    });

    // The probe is in flight: a concurrent call is rejected, not queued nor run.
    const rejection = breaker.execute(failingWork(calls));
    await expect(rejection).rejects.toThrow(CircuitOpenException);
    await expect(rejection).rejects.toMatchObject({
      code: 'CIRCUIT_OPEN',
      message: 'Circuit breaker is half-open; calls are rejected until the in-flight probe settles',
    });
    expect(breaker.state).toBe('half-open');
    expect(calls.count).toBe(3);

    release?.();
    await expect(pendingProbe).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });
});

describe('CircuitBreaker with an injectable clock', () => {
  it('derives every transition from the injected clock, not the system clock', async () => {
    const clockA = new AdvanceableClock(BASE_MS);
    const clockB = new AdvanceableClock(BASE_MS);
    const breakerA = buildBreaker(clockA);
    const breakerB = buildBreaker(clockB);
    const calls = { count: 0 };

    await expect(breakerA.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breakerA.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breakerB.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breakerB.execute(failingWork(calls))).rejects.toThrow('boom');

    // Only clockA advances through the cool-down: breakerA probes, breakerB stays rejected.
    clockA.advanceBy(5_000);
    await expect(breakerA.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breakerA.state).toBe('closed');

    await expect(breakerB.execute(async () => 'probe ok')).rejects.toThrow(CircuitOpenException);
    expect(breakerB.state).toBe('open');
  });
});

describe('CircuitBreaker combined with RetryPolicy', () => {
  const noSleep = async (): Promise<void> => {};

  it('counts one failure per breaker call: the breaker sees the failure only after retries are exhausted', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { failureThreshold: 2 });
    const retryPolicy = new RetryPolicy({
      maxAttempts: 3,
      baseDelayMs: 10,
      maxDelayMs: 10,
      jitterRatio: 0,
      sleep: noSleep,
      random: () => 0,
    });
    const attempts = { count: 0 };
    const work = failingWork(attempts);
    const callWithRetry = (): Promise<string> => retryPolicy.execute(work);

    await expect(breaker.execute(callWithRetry)).rejects.toThrow('boom');
    expect(attempts.count).toBe(3); // the retry policy ran all three attempts inside one breaker call
    expect(breaker.state).toBe('closed'); // the breaker counted a single failure

    await expect(breaker.execute(callWithRetry)).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');

    // While open, the breaker rejects before the retry policy gets to run anything.
    await expect(breaker.execute(callWithRetry)).rejects.toThrow(CircuitOpenException);
    expect(attempts.count).toBe(6);
  });

  it('does not count a failure when the retry policy eventually succeeds', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { failureThreshold: 2 });
    const retryPolicy = new RetryPolicy({
      maxAttempts: 3,
      baseDelayMs: 10,
      maxDelayMs: 10,
      jitterRatio: 0,
      sleep: noSleep,
      random: () => 0,
    });
    let attempts = 0;

    const result = await breaker.execute(() =>
      retryPolicy.execute(async () => {
        attempts += 1;
        if (attempts < 3) throw new Error(`attempt ${attempts} failed`);
        return 'recovered';
      }),
    );

    expect(result).toBe('recovered');
    expect(attempts).toBe(3);
    expect(breaker.state).toBe('closed');
  });
});

describe('CircuitBreaker stamps failures at settlement time', () => {
  /** Work that consumes `durationMs` of fake time before rejecting, simulating a slow call. */
  const slowFailure = (clock: AdvanceableClock, durationMs: number) => async (): Promise<string> => {
    clock.advanceBy(durationMs);
    throw new Error('boom');
  };

  it('trips on a failure that outlives the cool-down and starts the cool-down at settlement', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock, { windowMs: 10_000 });
    const calls = { count: 0 };
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breaker.execute(slowFailure(clock, 6_000))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    // The cool-down runs from the settlement at BASE+6_000, not from the admission at BASE.
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    clock.advanceBy(4_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    expect(calls.count).toBe(1);
    clock.advanceBy(1);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
  });

  it('trips when slow concurrent failures settle inside the window', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    const first = breaker.execute(slowFailure(clock, 1_500));
    const second = breaker.execute(slowFailure(clock, 1_500));
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    // Both settled at BASE+3_000, inside each other's window: the cool-down starts there.
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    clock.advanceBy(4_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    expect(calls.count).toBe(0);
  });

  it('does not trip on sequential slow failures settled further apart than the window', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    await expect(breaker.execute(slowFailure(clock, 1_500))).rejects.toThrow('boom');
    await expect(breaker.execute(slowFailure(clock, 1_500))).rejects.toThrow('boom');
    expect(breaker.state).toBe('closed');
  });

  it.each([
    { apartMs: 999, state: 'open' },
    { apartMs: 1_000, state: 'closed' },
  ])('is $state when two slow failures settle $apartMs ms apart in a 1000 ms window', async ({ apartMs, state }) => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const pendingCall = (): { call: Promise<string>; release: () => void } => {
      const { wait, release } = gate();
      const call = breaker.execute(async () => {
        await wait();
        throw new Error('boom');
      });
      return { call, release };
    };
    const first = pendingCall();
    const second = pendingCall();

    clock.advanceBy(1_500);
    first.release();
    await expect(first.call).rejects.toThrow('boom');
    clock.advanceBy(apartMs);
    second.release();
    await expect(second.call).rejects.toThrow('boom');

    expect(breaker.state).toBe(state);
  });

  it('restarts the cool-down when a slow probe fails, stamped at its settlement', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    clock.advanceBy(5_000); // cool-down elapsed: the next call is the probe
    await expect(breaker.execute(slowFailure(clock, 2_000))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    // The cool-down restarted at the probe failure settlement (BASE+7_000), not its admission (BASE+5_000).
    clock.advanceBy(4_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    clock.advanceBy(1);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });
});

describe('CircuitBreaker ignores late non-probe calls', () => {
  it('ignores a late success of a call admitted while closed while a probe is in flight', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    const late = gate();
    const lateCall = breaker.execute(async () => {
      await late.wait();
      return 'late ok';
    });
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    clock.advanceBy(5_000);
    const probeGate = gate();
    const probe = breaker.execute(async () => {
      await probeGate.wait();
      throw new Error('boom');
    });
    late.release();
    await expect(lateCall).resolves.toBe('late ok');
    expect(breaker.state).toBe('half-open');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    probeGate.release();
    await expect(probe).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
  });

  it('ignores a late failure of a call admitted while closed while a probe is in flight', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    const late = gate();
    const lateCall = breaker.execute(async () => {
      await late.wait();
      throw new Error('boom');
    });
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    clock.advanceBy(5_000);
    const probeGate = gate();
    const probe = breaker.execute(async () => {
      await probeGate.wait();
      return 'probe ok';
    });
    late.release();
    await expect(lateCall).rejects.toThrow('boom');
    expect(breaker.state).toBe('half-open');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    probeGate.release();
    await expect(probe).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });

  it('does not extend the cool-down on a late failure while open', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    const late = gate();
    const lateCall = breaker.execute(async () => {
      await late.wait();
      throw new Error('boom');
    });
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    clock.advanceBy(3_000);
    late.release();
    await expect(lateCall).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
    // The cool-down still runs from the original opening: the late failure did not extend it.
    clock.advanceBy(1_999);
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow(CircuitOpenException);
    clock.advanceBy(1);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');
  });

  it('ignores late failures of calls admitted before the breaker opened, after it recovers', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = buildBreaker(clock);
    const calls = { count: 0 };
    const pendingCall = (message: string): { call: Promise<string>; release: () => void } => {
      const { wait, release } = gate();
      const call = breaker.execute(async () => {
        await wait();
        throw new Error(message);
      });
      return { call, release };
    };
    const first = pendingCall('late 1');
    const second = pendingCall('late 2');
    const third = pendingCall('late 3');
    const fourth = pendingCall('late 4');

    first.release();
    await expect(first.call).rejects.toThrow('late 1');
    second.release();
    await expect(second.call).rejects.toThrow('late 2');
    expect(breaker.state).toBe('open');

    clock.advanceBy(5_000);
    await expect(breaker.execute(async () => 'probe ok')).resolves.toBe('probe ok');
    expect(breaker.state).toBe('closed');

    third.release();
    await expect(third.call).rejects.toThrow('late 3');
    fourth.release();
    await expect(fourth.call).rejects.toThrow('late 4');
    expect(breaker.state).toBe('closed');

    // Only calls made after the recovery count towards the threshold.
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('closed');
    await expect(breaker.execute(failingWork(calls))).rejects.toThrow('boom');
    expect(breaker.state).toBe('open');
  });
});