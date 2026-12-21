import type { HealthStatus, IHealthIndicator, IHealthResult } from './health.js';

/** The combined outcome: the overall `status` plus every indicator result, keyed by its name. */
export interface IHealthReport {
  readonly status: HealthStatus;
  readonly indicators: Readonly<Record<string, IHealthResult>>;
}

/**
 * Runs a set of `IHealthIndicator`s and combines their results into one report ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)).
 * The overall status is `'unhealthy'` when any indicator reports `'unhealthy'`, and `'healthy'`
 * otherwise; an empty set is vacuously healthy. An indicator whose `check()` fails is reported as
 * `'unhealthy'` with the error message in its `details`, so one broken dependency cannot hide the
 * state of the others.
 */
export class HealthAggregator {
  constructor(private readonly indicators: readonly IHealthIndicator[]) {}

  async check(): Promise<IHealthReport> {
    const entries = await Promise.all(
      this.indicators.map(
        async (indicator): Promise<readonly [string, IHealthResult]> => {
          try {
            return [indicator.name, await indicator.check()];
          } catch (error) {
            return [
              indicator.name,
              {
                status: 'unhealthy' as const,
                details: { error: error instanceof Error ? error.message : String(error) },
              },
            ];
          }
        },
      ),
    );

    const indicators: Record<string, IHealthResult> = Object.fromEntries(entries);
    const status: HealthStatus = entries.some(([, result]) => result.status === 'unhealthy')
      ? 'unhealthy'
      : 'healthy';
    return { status, indicators };
  }
}