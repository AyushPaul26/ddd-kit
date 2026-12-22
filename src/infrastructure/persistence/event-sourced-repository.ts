import type { IClock } from '../../application/clock/clock.js';
import { EventSourcedAggregateRoot } from '../../domain/aggregate-root/event-sourced-aggregate-root.js';
import type { DomainEvent } from '../../domain/events/domain-event.js';
import type { IEventStore } from '../../domain/events/event-store.js';
import type { ISnapshotPolicy } from '../../domain/events/snapshot-policy.js';
import type { ISnapshotStore } from '../../domain/events/snapshot-store.js';
import type { IWriteRepository } from '../../domain/repositories/write.repository.js';
import type { ValueObject } from '../../domain/value-objects/value-object.js';
import { SystemClock } from '../clock/system-clock.js';
import { storageKey } from '../repositories/storage-key.js';

/**
 * The snapshot wiring of the repository ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)),
 * grouped so snapshots are configured all at once or not at all. The `serialize`/`restore` callbacks
 * own the shape of the stored state, which stays opaque to the domain: the repository stores it in
 * the snapshot and hands it back on load.
 */
export interface ISnapshotOptions<TAggregate> {
  /** The snapshot store that keeps the latest snapshot of each stream. */
  store: ISnapshotStore;
  /** Decides when `save` takes a snapshot, from the events recorded since the last snapshot. */
  policy: ISnapshotPolicy;
  /** Flattens the aggregate's state into the shape the snapshot stores. */
  serialize(aggregate: TAggregate): unknown;
  /** Restores a stored state into an aggregate built by `create`, before replaying the later events. */
  restore(aggregate: TAggregate, state: unknown): void;
  /**
   * Supplies the present stamped into the snapshot's `takenAt`. Defaults to the system clock, so
   * existing usage keeps working; inject a `FixedClock` to make the stamp deterministic in tests.
   */
  clock?: IClock;
  /**
   * Optional hook invoked with the caught error whenever the best-effort snapshot step fails, before
   * the error is swallowed, so failures stay observable. The hook must not affect the save: an error
   * thrown by the hook — or a rejected promise it returns, for an async hook — is swallowed too and
   * the committed save still resolves.
   */
  onSnapshotError?: (error: unknown) => void;
}

export interface IEventSourcedRepositoryOptions<TId, TAggregate> {
  /**
   * Name of the aggregate type, the same one its events carry in `aggregateType`. It is part of the
   * stream name, so each type needs its own, and changing it leaves the stored streams and snapshots behind.
   */
  aggregateType: string;
  /** The event store that keeps the aggregate's stream. */
  eventStore: IEventStore;
  /** Builds an empty aggregate for an id; `findById` rehydrates the returned instance. */
  create(aggregateId: TId): TAggregate;
  /**
   * Optional snapshots: when present, `findById` restores the latest snapshot of the stream and
   * replays only the events after it, and `save` takes a snapshot per the policy after a successful
   * append. Without it the repository loads the whole stream and never snapshots.
   */
  snapshot?: ISnapshotOptions<TAggregate>;
}

/**
 * Generic write repository for event-sourced aggregates ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * it stores only events, never state. `findById` reads the whole stream (named after the
 * aggregate type and the storage key of the id, so two types can share an id and a store)
 * and rehydrates a new aggregate built by `create`, which carries the stored version; an id with no
 * stored events loads as `null`. `save` appends the recorded events with the loaded version as the
 * expected version and clears them only once the append succeeded, so a rejected save keeps its
 * events for a reload-and-retry. An event recorded while the append is pending also stays, for the
 * next save. The loaded version is `version - recorded events`: `apply` bumps
 * the version with each recorded event and rehydrated events are never recorded, so this is the
 * version the aggregate had when it was loaded (0 for a new one). Concurrency is the store's job: `IEventStore.append` rejects
 * with `VersionConflictException` when the stream is not at the expected version and stores nothing.
 * Saving does not publish on the event bus: the store keeps every event in one global order, which
 * is what the projections read ([ADR-0019](../../../docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md)).
 * Deleting is not supported: `IEventStore` has no delete operation and ADR-0015 defines no
 * tombstone, so `delete` throws.
 *
 * With the optional `snapshot` option, `findById` restores the latest snapshot of the stream and
 * replays only the events after it (`read` is inclusive, so from `version + 1`), and `save` takes a
 * snapshot per the policy after a successful append. Snapshots only skip replay: the event store
 * stays the source of truth, and the expected version stays correct because the rehydrated
 * aggregate carries the snapshot's version. The snapshot step is best-effort: it runs after the
 * events are durable, so any failure in it (`serialize`, the store's load or save) is swallowed and
 * never turns the committed save into a reported failure — the events stay the source of truth and
 * the next save simply takes no snapshot from a failed one. An aggregate that recorded another event
 * while the save was pending is not snapshotted: its state is ahead of the stored stream. When configured, the caught error is
 * reported to the optional `snapshot.onSnapshotError` hook before being swallowed, and the containment
 * covers async hooks too: a rejected promise returned by the hook is swallowed as well, never becoming
 * an unhandled rejection outside `save()`.
 */
export class EventSourcedRepository<
  TId extends ValueObject<unknown, unknown>,
  TAggregate extends EventSourcedAggregateRoot<TId>,
> implements IWriteRepository<TId, TAggregate>
{
  constructor(private readonly options: IEventSourcedRepositoryOptions<TId, TAggregate>) {}

  async save(aggregate: TAggregate): Promise<void> {
    const stream = this.streamOf(aggregate.id);
    const events: readonly DomainEvent[] = aggregate.peekDomainEvents();
    await this.options.eventStore.append(stream, events, aggregate.version - events.length);
    aggregate.clearDomainEvents(events.length);
    await this.takeSnapshotIfDue(stream, aggregate);
  }

  async findById(id: TId): Promise<TAggregate | null> {
    const stream = this.streamOf(id);
    const snapshots = this.options.snapshot;
    const snapshot = (await snapshots?.store.load(stream)) ?? null;
    if (snapshot !== null && snapshots !== undefined) {
      const aggregate = this.options.create(id);
      snapshots.restore(aggregate, snapshot.state);
      aggregate.restoreVersion(snapshot.version);
      // `read` is inclusive, so replay resumes after the version the snapshot represents.
      aggregate.rehydrate(await this.options.eventStore.read(stream, snapshot.version + 1));
      return aggregate;
    }
    const events = await this.options.eventStore.read(stream, 0);
    if (events.length === 0) {
      return null;
    }
    const aggregate = this.options.create(id);
    aggregate.rehydrate(events);
    return aggregate;
  }

  private streamOf(id: TId): string {
    return `${this.options.aggregateType}:${storageKey(id)}`;
  }

  /**
   * Takes the snapshot when the policy is due. Best-effort: it runs after `save` appended the events
   * and cleared the buffer, so the save is already committed; a failure of `serialize`, the store's
   * load or the store's save is swallowed on purpose so a snapshot failure never rejects the save
   * (a retry could not re-append the already-durable events). When `onSnapshotError` is configured,
   * the caught error is reported to it first; a throw from the hook — or a rejected promise returned
   * by an async hook — is swallowed too.
   */
  private async takeSnapshotIfDue(stream: string, aggregate: TAggregate): Promise<void> {
    const snapshots = this.options.snapshot;
    if (snapshots === undefined) {
      return;
    }
    try {
      const last = await snapshots.store.load(stream);
      if (aggregate.peekDomainEvents().length > 0) {
        // The state already includes events that are not stored; a later save takes the snapshot.
        return;
      }
      const eventsSinceLastSnapshot = aggregate.version - (last?.version ?? 0);
      if (!snapshots.policy.shouldSnapshot(eventsSinceLastSnapshot)) {
        return;
      }
      await snapshots.store.save({
        stream,
        version: aggregate.version,
        state: snapshots.serialize(aggregate),
        takenAt: (snapshots.clock ?? new SystemClock()).now(),
      });
    } catch (error) {
      // Snapshots are a pure optimization; the appended events are already durable.
      try {
        const reported: unknown = snapshots.onSnapshotError?.(error);
        if (isThenable(reported)) {
          // Contain an async hook rejection too, keeping the best-effort guarantee.
          reported.then(undefined, () => undefined);
        }
      } catch {
        // The hook must never change the save's outcome.
      }
    }
  }

  async delete(): Promise<void> {
    throw new Error('EventSourcedRepository does not support delete: the event store has no delete operation');
  }
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function';
}