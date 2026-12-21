import type { IMetrics, MetricTags } from '../../application/observability/metrics.js';

/** One counter as the adapter reads it back: the name and tags, plus how many times it was incremented. */
export interface IRecordedCounter {
  readonly name: string;
  readonly tags: Readonly<Record<string, string>>;
  readonly count: number;
}

/** One observation as the adapter reads it back: the name and tags, plus the recorded value. */
export interface IRecordedObservation {
  readonly name: string;
  readonly tags: Readonly<Record<string, string>>;
  readonly value: number;
}

/** Canonical key of a measurement: the name plus the tag entries sorted by key, so the same tags in a different order are the same record. */
function recordKey(name: string, tags: MetricTags): string {
  const entries = Object.entries(tags).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify([name, entries]);
}

/**
 * In-memory {@link IMetrics} for tests and prototypes, in the same spirit as the other in-memory
 * adapters: one process, nothing survives a restart, and everything recorded can be read back with
 * {@link counters} and {@link observations}, so tests assert what the middleware recorded
 * ([ADR-0018](../../../docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md)).
 * A real backend (Prometheus, OpenTelemetry, ...) ships as another adapter of the application; the
 * kit never depends on a metrics library.
 */
export class InMemoryMetrics implements IMetrics {
  private readonly counterRecords: Map<string, { readonly name: string; readonly tags: Record<string, string>; count: number }> = new Map();
  private readonly recorded: { readonly name: string; readonly tags: Record<string, string>; value: number }[] = [];

  increment(name: string, tags: MetricTags = {}): void {
    const key = recordKey(name, tags);
    const existing = this.counterRecords.get(key);
    if (existing === undefined) {
      this.counterRecords.set(key, { name, tags: { ...tags }, count: 1 });
      return;
    }
    existing.count += 1;
  }

  observe(name: string, value: number, tags: MetricTags = {}): void {
    this.recorded.push({ name, tags: { ...tags }, value });
  }

  /** Snapshot of the recorded counters, in first-record order; later records do not change earlier snapshots. */
  counters(): readonly IRecordedCounter[] {
    return [...this.counterRecords.values()].map(({ name, tags, count }) => ({ name, tags: { ...tags }, count }));
  }

  /** Snapshot of the recorded observations, in record order; later records do not change earlier snapshots. */
  observations(): readonly IRecordedObservation[] {
    return this.recorded.map(({ name, tags, value }) => ({ name, tags: { ...tags }, value }));
  }
}