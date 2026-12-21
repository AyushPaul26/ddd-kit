import type { IEventBus } from '../../application/events/event-bus.js';
import type { IHandledMessage } from '../../application/execution-context/execution-context.js';
import { currentHandledMessage } from '../../application/execution-context/execution-context-store.js';
import type { AggregateRoot } from '../../domain/aggregate-root/aggregate-root.js';
import type { DomainEvent } from '../../domain/events/domain-event.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import type { IWriteRepository } from '../../domain/repositories/write.repository.js';
import type { ValueObject } from '../../domain/value-objects/value-object.js';
import { storageKey } from './storage-key.js';

export interface IInMemoryWriteRepositoryOptions<TAggregate, TSnapshot> {
  /** Receives the events each saved aggregate recorded. */
  eventBus: IEventBus;
  /** Captures the state to store. Return a new value: the repository keeps it as it is. */
  toSnapshot(aggregate: TAggregate): TSnapshot;
  /** Rebuilds an aggregate from a stored snapshot at the stored version. */
  fromSnapshot(snapshot: TSnapshot, version: number): TAggregate;
}

/**
 * Stamps the envelope of a recorded event with the ambient handled message: the event takes the
 * context's `correlationId` and the handled message's id as `causationId`. A context that does not
 * travel with a bus dispatch has no message id, so it leaves the event's `causationId` as it was
 * recorded. The envelope fields are readonly by design (an event keeps the envelope it was recorded
 * with), so this contained cast is the single place in the kit that rewrites a recorded event, and
 * it only runs while a message is being handled.
 */
function stampEventEnvelope(event: DomainEvent, handled: IHandledMessage): void {
  const envelope = event as { correlationId: string; causationId: string | null };
  envelope.correlationId = handled.context.correlationId;
  if (handled.messageId !== null) envelope.causationId = handled.messageId;
}

interface IStored<TSnapshot> {
  readonly snapshot: TSnapshot;
  readonly version: number;
}

/**
 * Write repository for tests and prototypes: one process, nothing survives a restart.
 *
 * `save` accepts an aggregate only when its `version` is the stored one (0 for an id never stored) and
 * stores it at the next version; otherwise it throws `VersionConflictException`. After storing, it
 * publishes the recorded events on the event bus and then clears them. When a message is being
 * handled, the recorded events take its context's `correlationId` and its id as `causationId`
 * before publishing; outside handling they keep the envelope they were recorded with. If the bus
 * throws, the aggregate stays stored and keeps its events. A real repository must behave the same
 * on version conflicts.
 */
export class InMemoryWriteRepository<
  TId extends ValueObject<unknown, unknown>,
  TAggregate extends AggregateRoot<TId>,
  TSnapshot,
> implements IWriteRepository<TId, TAggregate> {
  private readonly stored = new Map<string, IStored<TSnapshot>>();

  constructor(private readonly options: IInMemoryWriteRepositoryOptions<TAggregate, TSnapshot>) {}

  async save(aggregate: TAggregate): Promise<void> {
    const key = storageKey(aggregate.id);
    const storedVersion = this.stored.get(key)?.version ?? 0;
    if (aggregate.version !== storedVersion) {
      throw new VersionConflictException(key, storedVersion, aggregate.version);
    }
    this.stored.set(key, { snapshot: this.options.toSnapshot(aggregate), version: storedVersion + 1 });
    const events = aggregate.peekDomainEvents();
    const handled = currentHandledMessage();
    if (handled !== undefined) {
      for (const event of events) stampEventEnvelope(event, handled);
    }
    await this.options.eventBus.publish(events);
    aggregate.clearDomainEvents();
  }

  async findById(id: TId): Promise<TAggregate | null> {
    const stored = this.stored.get(storageKey(id));
    return stored === undefined ? null : this.options.fromSnapshot(stored.snapshot, stored.version);
  }

  async delete(id: TId): Promise<void> {
    this.stored.delete(storageKey(id));
  }
}
