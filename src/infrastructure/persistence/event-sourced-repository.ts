import { EventSourcedAggregateRoot } from '../../domain/aggregate-root/event-sourced-aggregate-root.js';
import type { DomainEvent } from '../../domain/events/domain-event.js';
import type { IEventStore } from '../../domain/events/event-store.js';
import type { IWriteRepository } from '../../domain/repositories/write.repository.js';
import type { ValueObject } from '../../domain/value-objects/value-object.js';
import { storageKey } from '../repositories/storage-key.js';

export interface IEventSourcedRepositoryOptions<TId, TAggregate> {
  /** The event store that keeps the aggregate's stream. */
  eventStore: IEventStore;
  /** Builds an empty aggregate for an id; `findById` rehydrates the returned instance. */
  create(aggregateId: TId): TAggregate;
}

/**
 * Generic write repository for event-sourced aggregates ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * it stores only events, never state. `findById` reads the whole stream (the storage key of the id)
 * and rehydrates a new aggregate built by `create`, which carries the stored version; an id with no
 * stored events loads as `null`. `save` appends the recorded events with the loaded version as the
 * expected version and clears them only once the append succeeded, so a rejected save keeps its
 * events for a reload-and-retry. The loaded version is `version - recorded events`: `apply` bumps
 * the version with each recorded event and rehydrated events are never recorded, so this is the
 * version the aggregate had when it was loaded (0 for a new one). Concurrency is the store's job: `IEventStore.append` throws
 * `VersionConflictException` when the stream is not at the expected version and stores nothing.
 * Saving does not publish on the event bus: the store keeps every event in one global order, which
 * is what the projections read ([ADR-0019](../../../docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md)).
 * Deleting is not supported: `IEventStore` has no delete operation and ADR-0015 defines no
 * tombstone, so `delete` throws.
 */
export class EventSourcedRepository<
  TId extends ValueObject<unknown, unknown>,
  TAggregate extends EventSourcedAggregateRoot<TId>,
> implements IWriteRepository<TId, TAggregate>
{
  constructor(private readonly options: IEventSourcedRepositoryOptions<TId, TAggregate>) {}

  async save(aggregate: TAggregate): Promise<void> {
    const stream = storageKey(aggregate.id);
    const events: readonly DomainEvent[] = aggregate.peekDomainEvents();
    this.options.eventStore.append(stream, events, aggregate.version - events.length);
    aggregate.clearDomainEvents();
  }

  async findById(id: TId): Promise<TAggregate | null> {
    const events = this.options.eventStore.read(storageKey(id), 0);
    if (events.length === 0) {
      return null;
    }
    const aggregate = this.options.create(id);
    aggregate.rehydrate(events);
    return aggregate;
  }

  async delete(): Promise<void> {
    throw new Error('EventSourcedRepository does not support delete: the event store has no delete operation');
  }
}