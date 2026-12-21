import { ApplicationException } from '../../application/exceptions/application.exception.js';

/** Options that configure a {@link Timeout}. */
export interface ITimeoutOptions {
  /** Maximum time in milliseconds the call may take before it is cut. Must be a number > 0. */
  readonly timeoutMs: number;
  /** Optional external abort signal composed with the timeout: when it aborts, the work's signal aborts and the returned promise rejects with the signal's reason. */
  readonly signal?: AbortSignal;
}

/** Thrown when a call exceeds its timeout: the work did not settle before `timeoutMs` elapsed. */
export class TimeoutException extends ApplicationException<typeof TimeoutException.CODE> {
  static readonly CODE = 'TIMEOUT';

  constructor() {
    super(TimeoutException.CODE, 'The call exceeded its timeout: the work did not settle before timeoutMs elapsed');
  }
}

/**
 * Timeout wrapper that cuts a call exceeding its time through an `AbortSignal`
 * ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md),
 * issue #38): `execute` runs the work with an `AbortSignal` and, when `timeoutMs` elapses before the
 * call settles, aborts that signal and rejects with {@link TimeoutException}. The kit cannot cancel
 * the underlying call itself: the caller's work should honor the signal to release its resources.
 *
 * Semantics:
 * - A settlement after the timeout fired does not rescue the call: the returned promise already
 *   rejected with {@link TimeoutException}.
 * - The work's own error propagates unwrapped when the work fails before the timeout.
 * - An optional external `signal` composes with the timeout via `AbortSignal.any`: when it aborts,
 *   the work's signal aborts with it and the returned promise rejects with the signal's reason.
 * - The abort timer is cleared once the call settles, so it never keeps the event loop alive.
 *
 * Composition ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)):
 * - Circuit breaker (S2): `breaker.execute(() => timeout.execute(work))` — a timed-out call rejects,
 *   and the breaker counts one failure per `execute`, so the breaker counts the timeout as a failure.
 * - Retry policy: the timeout applies per attempt — `retryPolicy.execute(() => timeout.execute(work))`
 *   gives every attempt its own time budget; the breaker then sees one failure per breaker call, only
 *   after the retries are exhausted.
 */
export class Timeout {
  private readonly timeoutMs: number;
  private readonly signal: AbortSignal | undefined;

  constructor(options: ITimeoutOptions) {
    validateTimeoutOptions(options);
    this.timeoutMs = options.timeoutMs;
    this.signal = options.signal;
  }

  /**
   * Runs `work` with an `AbortSignal`, cutting it with {@link TimeoutException} when `timeoutMs`
   * elapses before the call settles. Resolves with the call's result otherwise.
   */
  async execute<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const signal = this.signal === undefined ? controller.signal : AbortSignal.any([this.signal, controller.signal]);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      const timeoutError = new TimeoutException();
      timer = setTimeout(() => {
        // Reject before aborting: work that settles synchronously on abort must not win the race.
        reject(timeoutError);
        controller.abort(timeoutError);
      }, this.timeoutMs);
    });

    const races: Array<Promise<T>> = [work(signal), timeoutPromise];
    const externalSignal = this.signal;
    let onExternalAbort: (() => void) | undefined;
    if (externalSignal !== undefined) {
      races.push(
        new Promise<never>((_resolve, reject) => {
          if (externalSignal.aborted) {
            reject(externalSignal.reason);
            return;
          }
          onExternalAbort = () => reject(externalSignal.reason);
          externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }),
      );
    }

    try {
      return await Promise.race(races);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      if (externalSignal !== undefined && onExternalAbort !== undefined) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
}

function validateTimeoutOptions(options: ITimeoutOptions): void {
  const { timeoutMs, signal } = options;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('Timeout requires timeoutMs to be a number > 0');
  }
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new Error('Timeout requires signal to be an AbortSignal when provided');
  }
}