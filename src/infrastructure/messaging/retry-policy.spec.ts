import { describe, expect, it } from 'vitest';

import { RetryPolicy } from './retry-policy.js';

const NO_JITTER = { jitterRatio: 0 } as const;

/** Sleep that records the requested delays instead of waiting, so tests never touch real timers. */
function recordingSleep(): { sleep: (delayMs: number) => Promise<void>; delays: number[] } {
  const delays: number[] = [];
  return {
    delays,
    async sleep(delayMs: number) {
      delays.push(delayMs);
    },
  };
}

describe('RetryPolicy', () => {
  describe('delayBefore', () => {
    it('grows the delay exponentially with the retry number when jitter is zero', () => {
      const policy = new RetryPolicy({ maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 10_000, ...NO_JITTER });

      expect(policy.delayBefore(1)).toBe(100);
      expect(policy.delayBefore(2)).toBe(200);
      expect(policy.delayBefore(3)).toBe(400);
      expect(policy.delayBefore(4)).toBe(800);
    });

    it('caps the exponential growth at maxDelayMs', () => {
      const policy = new RetryPolicy({ maxAttempts: 10, baseDelayMs: 100, maxDelayMs: 500, ...NO_JITTER });

      expect(policy.delayBefore(1)).toBe(100);
      expect(policy.delayBefore(2)).toBe(200);
      expect(policy.delayBefore(3)).toBe(400);
      expect(policy.delayBefore(4)).toBe(500);
      expect(policy.delayBefore(5)).toBe(500);
    });

    it('shortens the delay by up to jitterRatio using the injected random source', () => {
      const policy = new RetryPolicy({
        maxAttempts: 5,
        baseDelayMs: 100,
        maxDelayMs: 10_000,
        jitterRatio: 0.5,
        random: () => 1,
      });
      // random() === 1 removes the whole jitterRatio: the delay stays at its lower bound.
      expect(policy.delayBefore(1)).toBe(50);

      const unjittered = new RetryPolicy({
        maxAttempts: 5,
        baseDelayMs: 100,
        maxDelayMs: 10_000,
        jitterRatio: 0.5,
        random: () => 0,
      });
      expect(unjittered.delayBefore(1)).toBe(100);
    });

    it('keeps every jittered delay within [delay * (1 - jitterRatio), delay]', () => {
      const samples = [0, 0.25, 0.5, 0.75, 0.999];
      for (const random of samples) {
        const policy = new RetryPolicy({
          maxAttempts: 5,
          baseDelayMs: 100,
          maxDelayMs: 1_000,
          jitterRatio: 0.4,
          random: () => random,
        });
        for (const retry of [1, 2, 3, 4, 5]) {
          const cap = Math.min(100 * 2 ** (retry - 1), 1_000);
          const delay = policy.delayBefore(retry);
          expect(delay).toBeGreaterThanOrEqual(cap * 0.6);
          expect(delay).toBeLessThanOrEqual(cap);
        }
      }
    });

    it('refuses a retry number that is not an integer >= 1', () => {
      const policy = new RetryPolicy({ maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, ...NO_JITTER });

      expect(() => policy.delayBefore(0)).toThrow('RetryPolicy delayBefore requires retry to be an integer >= 1');
      expect(() => policy.delayBefore(-1)).toThrow(
        'RetryPolicy delayBefore requires retry to be an integer >= 1',
      );
      expect(() => policy.delayBefore(1.5)).toThrow(
        'RetryPolicy delayBefore requires retry to be an integer >= 1',
      );
    });
  });

  describe('canRetry', () => {
    it('allows a retry while fewer than maxAttempts attempts were made', () => {
      const policy = new RetryPolicy({ maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, ...NO_JITTER });

      expect(policy.canRetry(0)).toBe(true);
      expect(policy.canRetry(2)).toBe(true);
      expect(policy.canRetry(3)).toBe(false);
      expect(policy.canRetry(4)).toBe(false);
    });
  });

  describe('execute', () => {
    it('returns the result when the first attempt succeeds, without sleeping', async () => {
      const { sleep, delays } = recordingSleep();
      const policy = new RetryPolicy({ maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1_000, ...NO_JITTER, sleep });
      let attempts = 0;

      const result = await policy.execute(async (attempt) => {
        attempts = attempt;
        return 'ok';
      });

      expect(result).toBe('ok');
      expect(attempts).toBe(1);
      expect(delays).toEqual([]);
    });

    it('retries a failing operation up to maxAttempts, sleeping the backoff delays between attempts', async () => {
      const { sleep, delays } = recordingSleep();
      const policy = new RetryPolicy({ maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 10_000, ...NO_JITTER, sleep });
      const seen: number[] = [];
      const failure = new Error('mail server down');

      const error = await policy.execute(async (attempt) => {
        seen.push(attempt);
        throw failure;
      }).catch((caught: unknown) => caught);

      expect(error).toBe(failure);
      expect(seen).toEqual([1, 2, 3, 4]);
      expect(delays).toEqual([100, 200, 400]);
    });

    it('returns the result of the first attempt that succeeds', async () => {
      const { sleep, delays } = recordingSleep();
      const policy = new RetryPolicy({ maxAttempts: 5, baseDelayMs: 50, maxDelayMs: 10_000, ...NO_JITTER, sleep });
      let calls = 0;

      const result = await policy.execute(async () => {
        calls += 1;
        if (calls < 3) throw new Error('transient');
        return 'recovered';
      });

      expect(result).toBe('recovered');
      expect(calls).toBe(3);
      expect(delays).toEqual([50, 100]);
    });

    it('is deterministic: the same injected random source replays the same delay sequence', async () => {
      const sequence = [0.9, 0.1, 0.5];
      let index = 0;
      const random = () => sequence[index++] ?? 0;
      const first = recordingSleep();
      const second = recordingSleep();
      const firstPolicy = new RetryPolicy({
        maxAttempts: 4,
        baseDelayMs: 100,
        maxDelayMs: 10_000,
        jitterRatio: 0.5,
        random,
        sleep: first.sleep,
      });
      const secondPolicy = new RetryPolicy({
        maxAttempts: 4,
        baseDelayMs: 100,
        maxDelayMs: 10_000,
        jitterRatio: 0.5,
        random,
        sleep: second.sleep,
      });

      const failure = new Error('down');
      index = 0;
      await firstPolicy.execute(async () => {
        throw failure;
      }).catch(() => undefined);
      index = 0;
      await secondPolicy.execute(async () => {
        throw failure;
      }).catch(() => undefined);

      expect(second.delays).toEqual(first.delays);
      expect(first.delays).toHaveLength(3);
      expect(first.delays[0]).toBe(55.00000000000001); // jitterRatio 0.5 with random 0.9 applied to the 100ms base
    });
  });

  describe('option validation', () => {
    const valid = { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, ...NO_JITTER } as const;

    it('refuses a maxAttempts that is not an integer >= 1', () => {
      expect(
        () => new RetryPolicy({ ...valid, maxAttempts: 0 }),
      ).toThrow('RetryPolicy requires maxAttempts to be an integer >= 1');
      expect(
        () => new RetryPolicy({ ...valid, maxAttempts: 2.5 }),
      ).toThrow('RetryPolicy requires maxAttempts to be an integer >= 1');
    });

    it('refuses non-positive baseDelayMs or maxDelayMs', () => {
      expect(() => new RetryPolicy({ ...valid, baseDelayMs: 0 })).toThrow(
        'RetryPolicy requires baseDelayMs to be a number > 0',
      );
      expect(() => new RetryPolicy({ ...valid, baseDelayMs: -5 })).toThrow(
        'RetryPolicy requires baseDelayMs to be a number > 0',
      );
      expect(() => new RetryPolicy({ ...valid, maxDelayMs: 0 })).toThrow(
        'RetryPolicy requires maxDelayMs to be a number > 0',
      );
    });

    it('refuses a maxDelayMs below the baseDelayMs', () => {
      expect(
        () => new RetryPolicy({ ...valid, baseDelayMs: 100, maxDelayMs: 50 }),
      ).toThrow('RetryPolicy requires maxDelayMs to be >= baseDelayMs');
    });

    it('refuses a jitterRatio outside [0, 1)', () => {
      expect(() => new RetryPolicy({ ...valid, jitterRatio: -0.1 })).toThrow(
        'RetryPolicy requires jitterRatio to be a number in [0, 1)',
      );
      expect(() => new RetryPolicy({ ...valid, jitterRatio: 1 })).toThrow(
        'RetryPolicy requires jitterRatio to be a number in [0, 1)',
      );
    });

    it('refuses a sleep or random source that is not a function', () => {
      expect(
        () => new RetryPolicy({ ...valid, sleep: 'nope' as unknown as (delayMs: number) => Promise<void> }),
      ).toThrow('RetryPolicy requires sleep to be a function when provided');
      expect(
        () => new RetryPolicy({ ...valid, random: 'nope' as unknown as () => number }),
      ).toThrow('RetryPolicy requires random to be a function when provided');
    });
  });
});