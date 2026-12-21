import type { IClock } from '../../application/clock/clock.js';
import { ApplicationException } from '../../application/exceptions/application.exception.js';

/** States of the circuit breaker state machine ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)). */
export type CircuitBreakerState = 'closed' | 'open' | 'half-open';

/** Options that configure a {@link CircuitBreaker}. */
export interface ICircuitBreakerOptions {
  /** Number of failures inside the window that trip the breaker open. Must be an integer >= 1. */
  readonly failureThreshold: number;
  /** Window in milliseconds over which failures count; older failures stop counting. Must be a number > 0. */
  readonly windowMs: number;
  /** Cool-down in milliseconds the breaker stays open before allowing one probe. Must be a number > 0. */
  readonly cooldownMs: number;
  /** Clock that supplies the present; never read from the system clock directly, so time-dependent behavior stays deterministic in tests. */
  readonly clock: IClock;
}

/** Thrown when a call is rejected while the circuit breaker is open, before any work runs. */
export class CircuitOpenException extends ApplicationException<typeof CircuitOpenException.CODE> {
  static readonly CODE = 'CIRCUIT_OPEN';

  constructor() {
    super(CircuitOpenException.CODE, 'Circuit breaker is open; calls are rejected until the cool-down elapses');
  }
}

/**
 * Circuit breaker with a closed/open/half-open state machine ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md),
 * issue #37): a failure threshold, a window and a cool-down, wrapping any external call. It combines
 * with the {@link RetryPolicy} of [ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md):
 * pass a work callback that internally uses `RetryPolicy.execute` (as the outbox relay does), and the
 * breaker counts one failure per breaker call — the failure is seen only after the retries are
 * exhausted, and the half-open probe runs only then too.
 *
 * Semantics:
 * - `execute(work)` runs the call; a rejection counts as a failure stamped with the injected
 *   {@link IClock}'s present. Failures are kept in a sliding window: a failure older than
 *   `windowMs` stops counting, and a success does not clear the log.
 * - Closed turns open when the failures inside the window reach `failureThreshold`.
 * - Open rejects calls with {@link CircuitOpenException} without running work. After `cooldownMs`
 *   elapse, checked lazily on call (no timers), the breaker turns half-open and allows one probe.
 * - Half-open: a probe success closes the breaker and resets the failure log; a probe failure
 *   re-opens it and restarts the cool-down. While a probe is in flight, further calls are rejected.
 *
 * All time comes from the injected clock (`clock.now().getTime()`), never `Date.now()`, so tests
 * with an advanceable fake clock stay deterministic.
 */
export class CircuitBreaker {
  private readonly failureThreshold: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;
  private readonly clock: IClock;
  private readonly failureTimestamps: number[] = [];
  private currentState: CircuitBreakerState = 'closed';
  private openedAtMs: number | undefined;
  private probeInFlight = false;

  constructor(options: ICircuitBreakerOptions) {
    validateCircuitBreakerOptions(options);
    this.failureThreshold = options.failureThreshold;
    this.windowMs = options.windowMs;
    this.cooldownMs = options.cooldownMs;
    this.clock = options.clock;
  }

  /** Current state of the state machine: `closed`, `open` or `half-open`. */
  get state(): CircuitBreakerState {
    return this.currentState;
  }

  /**
   * Runs `work` behind the breaker. While open, rejects with {@link CircuitOpenException} without
   * running work; otherwise resolves with the call's result, counting a rejection as a failure.
   */
  async execute<T>(work: () => Promise<T>): Promise<T> {
    const now = this.clock.now().getTime();
    this.dropExpiredFailures(now);

    if (this.currentState === 'open') {
      if (now - (this.openedAtMs as number) < this.cooldownMs) {
        throw new CircuitOpenException();
      }
      this.currentState = 'half-open';
    }

    if (this.probeInFlight) {
      throw new CircuitOpenException();
    }
    if (this.currentState === 'half-open') {
      this.probeInFlight = true;
    }

    try {
      const result = await work();
      this.probeInFlight = false;
      if (this.currentState === 'half-open') {
        this.currentState = 'closed';
        this.openedAtMs = undefined;
        this.failureTimestamps.length = 0;
      }
      return result;
    } catch (error) {
      this.probeInFlight = false;
      this.failureTimestamps.push(now);
      if (
        this.currentState === 'half-open' ||
        (this.currentState === 'closed' && this.failureTimestamps.length >= this.failureThreshold)
      ) {
        this.currentState = 'open';
        this.openedAtMs = now;
      }
      throw error;
    }
  }

  /** Drops failures older than the window; a failure exactly `windowMs` old no longer counts. */
  private dropExpiredFailures(now: number): void {
    while (this.failureTimestamps.length > 0 && now - (this.failureTimestamps[0] as number) >= this.windowMs) {
      this.failureTimestamps.shift();
    }
  }
}

function validateCircuitBreakerOptions(options: ICircuitBreakerOptions): void {
  const { failureThreshold, windowMs, cooldownMs, clock } = options;
  if (!Number.isInteger(failureThreshold) || failureThreshold < 1) {
    throw new Error('CircuitBreaker requires failureThreshold to be an integer >= 1');
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('CircuitBreaker requires windowMs to be a number > 0');
  }
  if (typeof cooldownMs !== 'number' || !Number.isFinite(cooldownMs) || cooldownMs <= 0) {
    throw new Error('CircuitBreaker requires cooldownMs to be a number > 0');
  }
  if (clock === null || typeof clock !== 'object' || typeof clock.now !== 'function') {
    throw new Error('CircuitBreaker requires clock to provide now()');
  }
}