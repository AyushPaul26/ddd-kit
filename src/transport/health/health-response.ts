import type { IHealthReport } from '../../application/health/health-aggregator.js';
import type { HealthStatus, IHealthResult } from '../../application/health/health.js';

/** HTTP status of a health response: 200 when healthy, 503 when not. */
export const HEALTHY_STATUS = 200;
export const UNHEALTHY_STATUS = 503;

/** Liveness body: the overall `status` only, without any indicator detail. */
export interface ILivenessBody {
  readonly status: HealthStatus;
}

/** Readiness body: the overall `status` plus every indicator result, keyed by its name. */
export interface IReadinessBody {
  readonly status: HealthStatus;
  readonly indicators: Readonly<Record<string, IHealthResult>>;
}

/** A liveness response: the HTTP `status` to answer with and the body to send. */
export interface ILivenessResponse {
  readonly status: number;
  readonly body: ILivenessBody;
}

/** A readiness response: the HTTP `status` to answer with and the body to send. */
export interface IReadinessResponse {
  readonly status: number;
  readonly body: IReadinessBody;
}

function statusOf(report: IHealthReport): number {
  return report.status === 'healthy' ? HEALTHY_STATUS : UNHEALTHY_STATUS;
}

/**
 * Turns a health report ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md))
 * into a liveness response: HTTP 200 when the report is `'healthy'`, 503 when it is `'unhealthy'`.
 * The body carries the overall `status` only, so liveness never leaks indicator details. The report
 * is read, never mutated.
 */
export function toLivenessResponse(report: IHealthReport): ILivenessResponse {
  return { status: statusOf(report), body: { status: report.status } };
}

/**
 * Turns a health report ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md))
 * into a readiness response: HTTP 200 when the report is `'healthy'`, 503 when it is `'unhealthy'`.
 * The body carries the overall `status` plus the per-indicator results, so readiness explains what
 * is not ready. The report is read, never mutated.
 */
export function toReadinessResponse(report: IHealthReport): IReadinessResponse {
  return { status: statusOf(report), body: { status: report.status, indicators: report.indicators } };
}