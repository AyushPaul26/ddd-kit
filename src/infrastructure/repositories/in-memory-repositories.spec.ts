import { describe, expect, it } from 'vitest';

import { InMemoryEventBus } from '../buses/in-memory-event-bus.js';
import { AggregateRoot } from '../../domain/aggregate-root/aggregate-root.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { Criteria } from '../../domain/querying/criteria/criteria.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { UuidValueObject } from '../../domain/value-objects/uuid/uuid.value-object.js';
import { InMemoryReadRepository } from './in-memory-read-repository.js';
import { InMemoryWriteRepository } from './in-memory-write-repository.js';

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

class Counter extends AggregateRoot<UuidValueObject> {
  constructor(
    id: UuidValueObject,
    public value: number,
    version = 0,
  ) {
    super(id, version);
  }

  increment(): void {
    this.value += 1;
    this.record(new CounterIncremented(this.value, this.id.value, this.version));
  }
}

interface ICounterSnapshot {
  id: string;
  value: number;
}

function setup() {
  const eventBus = new InMemoryEventBus();
  const published: number[] = [];
  eventBus.subscribe(CounterIncremented, {
    handle: async (event) => {
      published.push(event.value);
    },
  });
  const repository = new InMemoryWriteRepository<UuidValueObject, Counter, ICounterSnapshot>({
    eventBus,
    toSnapshot: (counter) => ({ id: counter.id.value, value: counter.value }),
    fromSnapshot: (snapshot, version) => new Counter(new UuidValueObject(snapshot.id), snapshot.value, version),
  });
  return { repository, published };
}

describe('InMemoryWriteRepository', () => {
  it('returns null for an unknown id', async () => {
    const { repository } = setup();

    await expect(repository.findById(new UuidValueObject(ID_A))).resolves.toBeNull();
  });

  it('stores a new aggregate and reconstitutes it with the next version', async () => {
    const { repository } = setup();
    await repository.save(new Counter(new UuidValueObject(ID_A), 5));

    const found = await repository.findById(new UuidValueObject(ID_A));

    expect(found?.value).toBe(5);
    expect(found?.version).toBe(1);
  });

  it('returns a new instance each time, so changes are not saved without save()', async () => {
    const { repository } = setup();
    await repository.save(new Counter(new UuidValueObject(ID_A), 5));

    const first = await repository.findById(new UuidValueObject(ID_A));
    first?.increment();

    expect((await repository.findById(new UuidValueObject(ID_A)))?.value).toBe(5);
  });

  it('publishes the recorded events after storing, then clears them', async () => {
    const { repository, published } = setup();
    const counter = new Counter(new UuidValueObject(ID_A), 0);
    counter.increment();
    counter.increment();

    await repository.save(counter);

    expect(published).toEqual([1, 2]);
    expect(counter.peekDomainEvents()).toEqual([]);
  });

  it('rejects a save from a stale copy with VersionConflictException', async () => {
    const { repository, published } = setup();
    await repository.save(new Counter(new UuidValueObject(ID_A), 0));
    const first = await repository.findById(new UuidValueObject(ID_A));
    const second = await repository.findById(new UuidValueObject(ID_A));
    first?.increment();
    second?.increment();
    await repository.save(first as Counter);

    const conflict = repository.save(second as Counter);

    await expect(conflict).rejects.toBeInstanceOf(VersionConflictException);
    await expect(conflict).rejects.toMatchObject({ code: 'VERSION_CONFLICT', expectedVersion: 2, actualVersion: 1 });
    expect(published).toEqual([1]);
    expect(second?.peekDomainEvents()).toHaveLength(1);
  });

  it('rejects a new aggregate whose id is already stored', async () => {
    const { repository } = setup();
    await repository.save(new Counter(new UuidValueObject(ID_A), 0));

    await expect(repository.save(new Counter(new UuidValueObject(ID_A), 9))).rejects.toBeInstanceOf(
      VersionConflictException,
    );
  });

  it('rejects an aggregate with a version that was never stored', async () => {
    const { repository } = setup();

    await expect(repository.save(new Counter(new UuidValueObject(ID_A), 0, 3))).rejects.toMatchObject({
      expectedVersion: 0,
      actualVersion: 3,
    });
  });

  it('deletes by id and keeps the others', async () => {
    const { repository } = setup();
    await repository.save(new Counter(new UuidValueObject(ID_A), 1));
    await repository.save(new Counter(new UuidValueObject(ID_B), 2));

    await repository.delete(new UuidValueObject(ID_A));

    await expect(repository.findById(new UuidValueObject(ID_A))).resolves.toBeNull();
    expect((await repository.findById(new UuidValueObject(ID_B)))?.value).toBe(2);
  });
});

interface ICounterView {
  id: string;
  value: number;
}

describe('InMemoryReadRepository', () => {
  const create = () => new InMemoryReadRepository<string, ICounterView>({ idOf: (view) => view.id });

  it('finds a view by id, or null', async () => {
    const repository = create();
    repository.put({ id: 'a', value: 1 });

    await expect(repository.findById('a')).resolves.toEqual({ id: 'a', value: 1 });
    await expect(repository.findById('b')).resolves.toBeNull();
  });

  it('replaces the view with the same id', async () => {
    const repository = create();
    repository.put({ id: 'a', value: 1 });
    repository.put({ id: 'a', value: 2 });

    await expect(repository.findById('a')).resolves.toEqual({ id: 'a', value: 2 });
  });

  it('removes a view', async () => {
    const repository = create();
    repository.put({ id: 'a', value: 1 });
    repository.remove('a');

    await expect(repository.findById('a')).resolves.toBeNull();
  });

  it('answers findByCriteria with a page of the matching views', async () => {
    const repository = create();
    for (const [id, value] of [
      ['a', 3],
      ['b', 1],
      ['c', 2],
    ] as const) {
      repository.put({ id, value });
    }

    const result = await repository.findByCriteria(
      new Criteria()
        .addFilter({ field: 'value', operator: 'gt', value: 1 })
        .addSort({ field: 'value', direction: 'asc' })
        .paginate({ page: 1, pageSize: 1 }),
    );

    expect(result.items).toEqual([{ id: 'c', value: 2 }]);
    expect(result.total).toBe(2);
  });

  it('keys value-object ids by their primitives', async () => {
    const repository = new InMemoryReadRepository<UuidValueObject, ICounterView>({
      idOf: (view) => new UuidValueObject(view.id),
    });
    repository.put({ id: ID_A, value: 1 });

    await expect(repository.findById(new UuidValueObject(ID_A))).resolves.toEqual({ id: ID_A, value: 1 });
  });
});
