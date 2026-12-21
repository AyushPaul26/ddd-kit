import { describe, expect, it } from 'vitest';
import type { IClock } from '../../application/clock/clock.js';
import { CircuitBreaker, CircuitOpenException } from './circuit-breaker.js';
import { RetryPolicy } from '../messaging/retry-policy.js';
import { Timeout, TimeoutException } from './timeout.js';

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

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

/** Work that never settles on its own: it resolves only when its signal aborts. Captures the signal for assertions. */
function hangingWork(captured: { signal?: AbortSignal }): (signal: AbortSignal) => Promise<string> {
  return (signal: AbortSignal): Promise<string> =>
    new Promise((resolve) => {
      captured.signal = signal;
      signal.addEventListener('abort', () => resolve('settled after abort'), { once: true });
    });
}

describe('Timeout option validation', () => {
  it('rejects a non-positive or non-finite timeoutMs', () => {
    expect(() => new Timeout({ timeoutMs: 0 })).toThrowError('Timeout requires timeoutMs to be a number > 0');
    expect(() => new Timeout({ timeoutMs: -10 })).toThrowError('Timeout requires timeoutMs to be a number > 0');
    expect(() => new Timeout({ timeoutMs: Number.NaN })).toThrowError(
      'Timeout requires timeoutMs to be a number > 0',
    );
    expect(() => new Timeout({ timeoutMs: Number.POSITIVE_INFINITY })).toThrowError(
      'Timeout requires timeoutMs to be a number > 0',
    );
    expect(() => new Timeout({ timeoutMs: '50' as unknown as number })).toThrowError(
      'Timeout requires timeoutMs to be a number > 0',
    );
  });

  it('rejects a signal option that is not an AbortSignal', () => {
    expect(() => new Timeout({ timeoutMs: 50, signal: {} as AbortSignal })).toThrowError(
      'Timeout requires signal to be an AbortSignal when provided',
    );
  });

  it('accepts valid options, with and without the external signal', () => {
    expect(() => new Timeout({ timeoutMs: 50 })).not.toThrow();
    expect(() => new Timeout({ timeoutMs: 50, signal: new AbortController().signal })).not.toThrow();
  });
});

describe('Timeout cutting slow calls (S1)', () => {
  it('cuts a slow call with TimeoutException and aborts the signal the work received', async () => {
    const timeout = new Timeout({ timeoutMs: 10 });
    const captured: { signal?: AbortSignal } = {};
    const startedAt = Date.now();

    const failure = await timeout.execute(hangingWork(captured)).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(TimeoutException);
    expect(failure).toMatchObject({ code: 'TIMEOUT' });
    // Loose upper bound only: the spec never depends on wall-clock precision.
    expect(Date.now() - startedAt).toBeLessThan(1_000);
    expect(captured.signal?.aborted).toBe(true);
  });

  it('resolves a fast call without aborting its signal', async () => {
    const timeout = new Timeout({ timeoutMs: 500 });
    const captured: { signal?: AbortSignal } = {};

    await expect(timeout.execute(async (signal) => {
      captured.signal = signal;
      return 'ok';
    })).resolves.toBe('ok');

    expect(captured.signal?.aborted).toBe(false);
  });

  it('propagates the work error unwrapped when the work fails before the timeout', async () => {
    const timeout = new Timeout({ timeoutMs: 500 });
    await expect(timeout.execute(async () => {
      throw new Error('boom');
    })).rejects.toThrow('boom');
  });

  it('does not let a late settlement rescue a call the timeout already cut', async () => {
    const timeout = new Timeout({ timeoutMs: 10 });
    await expect(timeout.execute(async () => {
      await sleep(50); // settles well after the timeout fired
      return 'late';
    })).rejects.toThrow(TimeoutException);
  });
});

describe('Timeout counting as a failure for the circuit breaker (S2)', () => {
  it('opens the breaker at the failure threshold when calls time out', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = new CircuitBreaker({ failureThreshold: 2, windowMs: 1_000, cooldownMs: 5_000, clock });
    const timeout = new Timeout({ timeoutMs: 10 });
    const captured: { signal?: AbortSignal } = {};

    await expect(breaker.execute(() => timeout.execute(hangingWork(captured)))).rejects.toThrow(TimeoutException);
    expect(breaker.state).toBe('closed'); // one failure: still below the threshold

    await expect(breaker.execute(() => timeout.execute(hangingWork(captured)))).rejects.toThrow(TimeoutException);
    expect(breaker.state).toBe('open'); // the timed-out call counted as a breaker failure

    // While open, the breaker rejects before the timeout ever runs work.
    await expect(breaker.execute(() => timeout.execute(hangingWork(captured)))).rejects.toThrow(CircuitOpenException);
  });

  it('does not count a failure when the call finishes within the timeout', async () => {
    const clock = new AdvanceableClock(BASE_MS);
    const breaker = new CircuitBreaker({ failureThreshold: 1, windowMs: 1_000, cooldownMs: 5_000, clock });
    const timeout = new Timeout({ timeoutMs: 500 });

    await expect(breaker.execute(() => timeout.execute(async () => 'ok'))).resolves.toBe('ok');
    expect(breaker.state).toBe('closed');
  });
});

describe('Timeout composed with RetryPolicy', () => {
  const noSleep = async (): Promise<void> => {};

  it('applies the timeout per attempt: retryPolicy.execute(() => timeout.execute(work)) gives every attempt its own budget', async () => {
    const retryPolicy = new RetryPolicy({
      maxAttempts: 3,
      baseDelayMs: 10,
      maxDelayMs: 10,
      jitterRatio: 0,
      sleep: noSleep,
      random: () => 0,
    });
    const timeout = new Timeout({ timeoutMs: 10 });
    const captured: { signal?: AbortSignal } = {};
    const attempts = { count: 0 };
    const work = (signal: AbortSignal): Promise<string> => {
      attempts.count += 1;
      return hangingWork(captured)(signal);
    };

    await expect(retryPolicy.execute(() => timeout.execute(work))).rejects.toThrow(TimeoutException);
    expect(attempts.count).toBe(3); // every attempt ran and was cut by its own timeout
  });
});

describe('Timeout with an external signal', () => {
  it('rejects with the external signal reason when the caller aborts first, aborting the work signal too', async () => {
    const controller = new AbortController();
    const timeout = new Timeout({ timeoutMs: 10_000, signal: controller.signal });
    const captured: { signal?: AbortSignal } = {};

    const pending = timeout.execute(hangingWork(captured));
    controller.abort(new Error('caller cancelled'));

    await expect(pending).rejects.toThrow('caller cancelled');
    expect(captured.signal?.aborted).toBe(true);
  });
});