/** Options that configure a {@link RetryPolicy}. */
export interface IRetryPolicyOptions {
  /** Total number of attempts, including the first one. Must be an integer >= 1. */
  readonly maxAttempts: number;
  /** Delay in milliseconds before the first retry; each later retry doubles it. Must be a number > 0. */
  readonly baseDelayMs: number;
  /** Upper bound in milliseconds for the exponential growth. Must be a number > 0 and >= `baseDelayMs`. */
  readonly maxDelayMs: number;
  /** Fraction in [0, 1) of the delay that jitter removes at random. Defaults to 0.5 (equal jitter). */
  readonly jitterRatio?: number;
  /** Sleep used between attempts; injectable so tests never touch real timers. Defaults to a real-timer sleep. */
  readonly sleep?: (delayMs: number) => Promise<void>;
  /** Random source in [0, 1) used for jitter; injectable so tests are deterministic. Defaults to `Math.random`. */
  readonly random?: () => number;
}

const DEFAULT_JITTER_RATIO = 0.5;

/**
 * Retry policy with exponential backoff and jitter ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)):
 * a `RetryPolicy` with a maximum of attempts, used by the relay, the consumer and any external call.
 * The delay before retry `n` (1-based) is `min(baseDelayMs * 2^(n-1), maxDelayMs)`, then shortened by
 * up to `jitterRatio` of itself with the injected random source, so it lands within
 * `[delay * (1 - jitterRatio), delay]`. Both the sleep and the random source are injectable, which
 * makes the policy fully deterministic in tests.
 */
export class RetryPolicy {
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly jitterRatio: number;
  private readonly sleep: (delayMs: number) => Promise<void>;
  private readonly random: () => number;

  constructor(options: IRetryPolicyOptions) {
    validateRetryPolicyOptions(options);
    const { maxAttempts, baseDelayMs, maxDelayMs, jitterRatio = DEFAULT_JITTER_RATIO, sleep, random } = options;
    this.maxAttempts = maxAttempts;
    this.baseDelayMs = baseDelayMs;
    this.maxDelayMs = maxDelayMs;
    this.jitterRatio = jitterRatio;
    this.sleep = sleep ?? defaultSleep;
    this.random = random ?? Math.random;
  }

  /** True while `attemptsMade` is below the maximum of attempts, so another attempt is allowed. */
  canRetry(attemptsMade: number): boolean {
    return attemptsMade < this.maxAttempts;
  }

  /**
   * Delay in milliseconds before retry `retry` (1-based: retry 1 follows the first failure). Grows
   * exponentially from `baseDelayMs`, capped at `maxDelayMs`, then shortened by up to `jitterRatio`
   * of itself with the injected random source.
   */
  delayBefore(retry: number): number {
    if (!Number.isInteger(retry) || retry < 1) {
      throw new Error('RetryPolicy delayBefore requires retry to be an integer >= 1');
    }
    const capped = Math.min(this.baseDelayMs * 2 ** (retry - 1), this.maxDelayMs);
    return capped * (1 - this.jitterRatio * this.random());
  }

  /**
   * Runs `work` with attempt numbers 1..`maxAttempts`, sleeping `delayBefore` between failed attempts.
   * Resolves with the first successful result; when every attempt fails, propagates the last error
   * unwrapped.
   */
  async execute<T>(work: (attempt: number) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await work(attempt);
      } catch (error) {
        if (attempt >= this.maxAttempts) throw error;
        await this.sleep(this.delayBefore(attempt));
      }
    }
  }
}

function validateRetryPolicyOptions(options: IRetryPolicyOptions): void {
  const { maxAttempts, baseDelayMs, maxDelayMs, jitterRatio = DEFAULT_JITTER_RATIO, sleep, random } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new Error('RetryPolicy requires maxAttempts to be an integer >= 1');
  }
  if (typeof baseDelayMs !== 'number' || !Number.isFinite(baseDelayMs) || baseDelayMs <= 0) {
    throw new Error('RetryPolicy requires baseDelayMs to be a number > 0');
  }
  if (typeof maxDelayMs !== 'number' || !Number.isFinite(maxDelayMs) || maxDelayMs <= 0) {
    throw new Error('RetryPolicy requires maxDelayMs to be a number > 0');
  }
  if (maxDelayMs < baseDelayMs) {
    throw new Error('RetryPolicy requires maxDelayMs to be >= baseDelayMs');
  }
  if (typeof jitterRatio !== 'number' || !Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio >= 1) {
    throw new Error('RetryPolicy requires jitterRatio to be a number in [0, 1)');
  }
  if (sleep !== undefined && typeof sleep !== 'function') {
    throw new Error('RetryPolicy requires sleep to be a function when provided');
  }
  if (random !== undefined && typeof random !== 'function') {
    throw new Error('RetryPolicy requires random to be a function when provided');
  }
}

async function defaultSleep(delayMs: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}