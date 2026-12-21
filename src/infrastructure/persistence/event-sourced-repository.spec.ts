import { describe, expect, it } from 'vitest';

import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { EventSourcedAggregateRoot } from '../../domain/aggregate-root/event-sourced-aggregate-root.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { UuidValueObject } from '../../domain/value-objects/uuid/uuid.value-object.js';
import { InMemoryEventStore } from './in-memory-event-store.js';
import { EventSourcedRepository } from './event-sourced-repository.js';
import { storageKey } from '../repositories/storage-key.js';

const ID_A = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const ID_B = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';

class CounterIncremented extends DomainEvent {
  static readonly EVENT_NAME = 'COUNTER_INCREMENTED';

  constructor(
    readonly value: number,
    aggregateId: string,
    aggregateVersion: number,
  ) {
    super(
      generateEventMetadata({
        occurredAt: new Date('2026-01-01T00:00:00Z'),
        aggregateId,
        aggregateType: 'Counter',
        aggregateVersion,
      }),
    );
  }
}

class Counter extends EventSourcedAggregateRoot<UuidValueObject> {
  constructor(
    id: UuidValueObject,
    public value = 0,
  ) {
    super(id);
  }

  protected handleChange(event: DomainEvent): void {
    if (event instanceof CounterIncremented) {
      this.value += event.value;
    }
  }

  incrementBy(value: number): void {
    this.apply(new CounterIncremented(value, this.id.value, this.version + 1));
  }
}

function setup() {
  const eventStore = new InMemoryEventStore();
  const repository = new EventSourcedRepository<UuidValueObject, Counter>({
    eventStore,
    create: (id) => new Counter(id),
  });
  return { repository, eventStore };
}

function values(events: readonly DomainEvent[]): number[] {
  return events.map((stored) => (stored as CounterIncremented).value);
}

describe('EventSourcedRepository', () => {
  it('loads a stored history as a new aggregate with its state and version, recording nothing', async () => {
    const { repository } = setup();
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);
    await repository.save(counter);

    const found = await repository.findById(new UuidValueObject(ID_A));

    expect(found?.value).toBe(3);
    expect(found?.version).toBe(2);
    expect(found?.peekDomainEvents()).toEqual([]);
  });

  it('returns null for an unknown id', async () => {
    const { repository } = setup();

    await expect(repository.findById(new UuidValueObject(ID_B))).resolves.toBeNull();
  });

  it('keys the stream by the id storage key, so equal value-object ids share the stream', async () => {
    const { repository, eventStore } = setup();
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await repository.save(counter);

    expect(eventStore.read(storageKey(new UuidValueObject(ID_A)), 0)).toHaveLength(1);
    expect((await repository.findById(new UuidValueObject(ID_A)))?.value).toBe(1);
  });

  it('appends the recorded events with the aggregate version as expectedVersion, then clears them', async () => {
    const { repository, eventStore } = setup();
    const stream = storageKey(new UuidValueObject(ID_A));
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);

    await repository.save(counter);

    expect(values(eventStore.read(stream, 0))).toEqual([1, 2]);
    expect(eventStore.readAll(0).map((stored) => stored.position)).toEqual([1, 2]);
    expect(counter.peekDomainEvents()).toEqual([]);

    const reloaded = await repository.findById(new UuidValueObject(ID_A));
    reloaded?.incrementBy(4);

    await repository.save(reloaded as Counter);

    expect(values(eventStore.read(stream, 0))).toEqual([1, 2, 4]);
    expect(eventStore.readAll(0).map((stored) => stored.position)).toEqual([1, 2, 3]);
    expect(reloaded?.peekDomainEvents()).toEqual([]);
    expect(reloaded?.version).toBe(3);
  });

  it('surfaces the store VersionConflictException on a stale save and leaves the stored stream and recorded events unchanged', async () => {
    const { repository, eventStore } = setup();
    const stream = storageKey(new UuidValueObject(ID_A));
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    await repository.save(counter);
    const first = await repository.findById(new UuidValueObject(ID_A));
    const second = await repository.findById(new UuidValueObject(ID_A));
    first?.incrementBy(2);
    second?.incrementBy(3);
    await repository.save(first as Counter);

    const conflict = repository.save(second as Counter);

    await expect(conflict).rejects.toBeInstanceOf(VersionConflictException);
    await expect(conflict).rejects.toMatchObject({ code: VersionConflictException.CODE, expectedVersion: 1, actualVersion: 2 });
    expect(values(eventStore.read(stream, 0))).toEqual([1, 2]);
    expect(eventStore.readAll(0)).toHaveLength(2);
    expect(second?.peekDomainEvents()).toHaveLength(1);
  });
});