/**
 * Port that reports the health of the components the application depends on ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)).
 * Each external dependency (database, queue, HTTP service) ships its own indicator, and the
 * aggregator combines them into one result, so the kit depends on none of them: the HTTP health
 * response itself is another piece ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)).
 */

/** The state of a check: `'healthy'` when the component works, `'unhealthy'` when it does not. */
export type HealthStatus = 'healthy' | 'unhealthy';

/** The outcome of one check: the `status` reached plus optional structured `details` that explain it. */
export interface IHealthResult {
  readonly status: HealthStatus;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface IHealthIndicator {
  /** Stable name that identifies the checked component; the aggregator keys results by it. */
  readonly name: string;

  /** Checks the component once and returns its result. */
  check(): Promise<IHealthResult>;
}