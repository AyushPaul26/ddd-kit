/**
 * Port that receives the kit's measurements ([ADR-0018](../../../docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md)).
 * The bus middlewares record durations and outcomes through this port, so an application connects
 * Prometheus, OpenTelemetry or any other backend without the kit depending on it: the in-memory
 * metrics ship with the kit, and a real backend is another adapter of the application.
 */
/** Labels that further qualify a measurement; values are strings, the shape every metrics backend accepts. */
export type MetricTags = Readonly<Record<string, string>>;

export interface IMetrics {
  /** Adds one to the counter `name` for `tags`. No-op semantics belong to the adapter; the port only names the record. */
  increment(name: string, tags?: MetricTags): void;

  /** Records the observed `value` (typically milliseconds) for the measurement `name` and `tags`. */
  observe(name: string, value: number, tags?: MetricTags): void;
}