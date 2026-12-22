import { describe, expect, it } from 'vitest';

import type { IClock } from '../../application/clock/clock.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { EventSourcedAggregateRoot } from '../../domain/aggregate-root/event-sourced-aggregate-root.js';
import type { ISnapshotStore } from '../../domain/events/snapshot-store.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { UuidValueObject } from '../../domain/value-objects/uuid/uuid.value-object.js';
import { FixedClock } from '../clock/fixed-clock.js';
import { InMemoryEventStore } from './in-memory-event-store.js';
import { InMemorySnapshotStore } from './in-memory-snapshot-store.js';
import { EveryNEventsSnapshotPolicy } from './every-n-events-snapshot-policy.js';
import { EventSourcedRepository } from './event-sourced-repository.js';

const ID_A = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const ID_B = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';
const COUNTER_STREAM = `Counter:string:${ID_A}`;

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
    aggregateType: 'Counter',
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

  it('keys the stream by the aggregate type and the id storage key, so equal value-object ids share the stream', async () => {
    const { repository, eventStore } = setup();
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await repository.save(counter);

    expect(await eventStore.read(COUNTER_STREAM, 0)).toHaveLength(1);
    expect((await repository.findById(new UuidValueObject(ID_A)))?.value).toBe(1);
  });

  it('keeps the streams and snapshots of two aggregate types with the same id apart', async () => {
    const eventStore = new InMemoryEventStore();
    const snapshotStore = new InMemorySnapshotStore();
    const repositoryOf = (aggregateType: string) =>
      new EventSourcedRepository<UuidValueObject, Counter>({
        aggregateType,
        eventStore,
        create: (id) => new Counter(id),
        snapshot: {
          store: snapshotStore,
          policy: new EveryNEventsSnapshotPolicy(1),
          serialize: (aggregate) => aggregate.value,
          restore: (aggregate, state) => {
            aggregate.value = state as number;
          },
        },
      });
    const users = repositoryOf('User');
    const carts = repositoryOf('Cart');
    const id = new UuidValueObject(ID_A);
    const user = new Counter(id);
    user.incrementBy(1);
    await users.save(user);

    await expect(carts.findById(id)).resolves.toBeNull();

    const cart = new Counter(id);
    cart.incrementBy(5);
    await expect(carts.save(cart)).resolves.toBeUndefined();

    expect((await users.findById(id))?.value).toBe(1);
    expect((await carts.findById(id))?.value).toBe(5);
    expect(values(await eventStore.read(`User:string:${ID_A}`, 0))).toEqual([1]);
    expect(values(await eventStore.read(`Cart:string:${ID_A}`, 0))).toEqual([5]);
    expect((await snapshotStore.load(`User:string:${ID_A}`))?.state).toBe(1);
    expect((await snapshotStore.load(`Cart:string:${ID_A}`))?.state).toBe(5);
  });

  it('appends the recorded events with the aggregate version as expectedVersion, then clears them', async () => {
    const { repository, eventStore } = setup();
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);

    await repository.save(counter);

    expect(values(await eventStore.read(stream, 0))).toEqual([1, 2]);
    expect((await eventStore.readAll(0)).map((stored) => stored.position)).toEqual([1, 2]);
    expect(counter.peekDomainEvents()).toEqual([]);

    const reloaded = await repository.findById(new UuidValueObject(ID_A));
    reloaded?.incrementBy(4);

    await repository.save(reloaded as Counter);

    expect(values(await eventStore.read(stream, 0))).toEqual([1, 2, 4]);
    expect((await eventStore.readAll(0)).map((stored) => stored.position)).toEqual([1, 2, 3]);
    expect(reloaded?.peekDomainEvents()).toEqual([]);
    expect(reloaded?.version).toBe(3);
  });

  it('surfaces the store VersionConflictException on a stale save and leaves the stored stream and recorded events unchanged', async () => {
    const { repository, eventStore } = setup();
    const stream = COUNTER_STREAM;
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
    expect(values(await eventStore.read(stream, 0))).toEqual([1, 2]);
    expect(await eventStore.readAll(0)).toHaveLength(2);
    expect(second?.peekDomainEvents()).toHaveLength(1);
  });

  it('rejects the save and keeps the recorded events when an asynchronous append fails after it started', async () => {
    const { repository, eventStore } = setup();
    const failure = new Error('connection lost');
    eventStore.append = async () => {
      await Promise.resolve();
      throw failure;
    };
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).rejects.toBe(failure);

    expect(values(counter.peekDomainEvents())).toEqual([1]);
  });

  it('keeps an event recorded while the append is pending, so the next save stores it', async () => {
    const { repository, eventStore } = setup();
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    const pending = repository.save(counter);
    counter.incrementBy(2);
    await pending;

    expect(values(counter.peekDomainEvents())).toEqual([2]);

    await repository.save(counter);

    expect(values(await eventStore.read(COUNTER_STREAM, 0))).toEqual([1, 2]);
    expect(counter.peekDomainEvents()).toEqual([]);
  });
});

describe('EventSourcedRepository with snapshots', () => {
  function setupWithSnapshots(
    every: number,
    overrides: {
      serialize?: (aggregate: Counter) => unknown;
      store?: ISnapshotStore;
      clock?: IClock;
      onSnapshotError?: (error: unknown) => void;
    } = {},
  ) {
    const eventStore = new InMemoryEventStore();
    const snapshotStore = new InMemorySnapshotStore();
    const repository = new EventSourcedRepository<UuidValueObject, Counter>({
      aggregateType: 'Counter',
      eventStore,
      create: (id) => new Counter(id),
      snapshot: {
        store: overrides.store ?? snapshotStore,
        policy: new EveryNEventsSnapshotPolicy(every),
        serialize: overrides.serialize ?? ((aggregate) => ({ value: aggregate.value })),
        restore: (aggregate, state) => {
          aggregate.value = (state as { value: number }).value;
        },
        ...(overrides.clock !== undefined ? { clock: overrides.clock } : {}),
        ...(overrides.onSnapshotError !== undefined ? { onSnapshotError: overrides.onSnapshotError } : {}),
      },
    });
    return { repository, eventStore, snapshotStore };
  }

  it('loads from the latest snapshot and replays only the events after it', async () => {
    const { repository, snapshotStore } = setupWithSnapshots(3);
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);
    counter.incrementBy(3);
    await repository.save(counter);

    const reloaded = await repository.findById(new UuidValueObject(ID_A));
    reloaded?.incrementBy(4);
    reloaded?.incrementBy(5);
    await repository.save(reloaded as Counter);

    const found = await repository.findById(new UuidValueObject(ID_A));

    expect(found?.value).toBe(15);
    expect(found?.version).toBe(5);
    expect(found?.peekDomainEvents()).toEqual([]);
    expect((await snapshotStore.load(stream))?.version).toBe(3);
  });

  it('keeps the snapshot version when no event follows it, so the next save expects the right version', async () => {
    const { repository, eventStore } = setupWithSnapshots(2);
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);
    await repository.save(counter);

    const found = await repository.findById(new UuidValueObject(ID_A));

    expect(found?.version).toBe(2);
    expect(found?.value).toBe(3);

    found?.incrementBy(3);
    await repository.save(found as Counter);

    expect(values(await eventStore.read(COUNTER_STREAM, 0))).toEqual([1, 2, 3]);
  });

  it('takes no snapshot before the policy threshold', async () => {
    const { repository, snapshotStore } = setupWithSnapshots(3);
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    counter.incrementBy(2);

    await repository.save(counter);

    expect(await snapshotStore.load(COUNTER_STREAM)).toBeNull();
  });

  it('stores the snapshot with the stream key, the aggregate version, the serialized state and a takenAt', async () => {
    const { repository, snapshotStore } = setupWithSnapshots(1);
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(2);

    await repository.save(counter);

    expect(await snapshotStore.load(COUNTER_STREAM)).toMatchObject({
      stream: COUNTER_STREAM,
      version: 1,
      state: { value: 2 },
    });
    expect((await snapshotStore.load(COUNTER_STREAM))?.takenAt).toBeInstanceOf(Date);
  });

  it('resolves the save and keeps the events appended when the serialize step of the snapshot throws', async () => {
    const { repository, eventStore, snapshotStore } = setupWithSnapshots(1, {
      serialize: () => {
        throw new Error('cannot serialize');
      },
    });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(values(await eventStore.read(stream, 0))).toEqual([1]);
    expect(counter.peekDomainEvents()).toEqual([]);
    expect(await snapshotStore.load(stream)).toBeNull();
  });

  it('resolves the save and keeps the events appended when the snapshot store load throws', async () => {
    const inner = new InMemorySnapshotStore();
    const { repository, eventStore } = setupWithSnapshots(1, {
      store: {
        load: async () => {
          throw new Error('snapshot store unavailable');
        },
        save: (snapshot) => inner.save(snapshot),
      },
    });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(values(await eventStore.read(stream, 0))).toEqual([1]);
    expect(counter.peekDomainEvents()).toEqual([]);
  });

  it('resolves the save and keeps the events appended when the snapshot store save throws', async () => {
    const inner = new InMemorySnapshotStore();
    const { repository, eventStore } = setupWithSnapshots(1, {
      store: {
        load: (stream) => inner.load(stream),
        save: async () => {
          throw new Error('snapshot store unavailable');
        },
      },
    });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(values(await eventStore.read(stream, 0))).toEqual([1]);
    expect(counter.peekDomainEvents()).toEqual([]);
    expect(await inner.load(stream)).toBeNull();
  });

  it('reports a snapshot save that rejects asynchronously to onSnapshotError and still resolves the save', async () => {
    const failure = new Error('snapshot store unavailable');
    const reported: unknown[] = [];
    const { repository, eventStore } = setupWithSnapshots(1, {
      store: {
        load: async () => null,
        save: async () => {
          await Promise.resolve();
          throw failure;
        },
      },
      onSnapshotError: (error) => {
        reported.push(error);
      },
    });
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(reported).toEqual([failure]);
    expect(values(await eventStore.read(COUNTER_STREAM, 0))).toEqual([1]);
  });

  it('takes no snapshot of a state with events that are not stored yet', async () => {
    const { repository, snapshotStore } = setupWithSnapshots(1);
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    const pending = repository.save(counter);
    counter.incrementBy(2);
    await pending;

    expect(await snapshotStore.load(stream)).toBeNull();

    await repository.save(counter);

    expect(await snapshotStore.load(stream)).toMatchObject({ version: 2, state: { value: 3 } });
  });

  it('reports the swallowed snapshot failure to onSnapshotError while the save still resolves and the events stay appended', async () => {
    const reported: unknown[] = [];
    const { repository, eventStore, snapshotStore } = setupWithSnapshots(1, {
      serialize: () => {
        throw new Error('cannot serialize');
      },
      onSnapshotError: (error) => {
        reported.push(error);
      },
    });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(reported).toHaveLength(1);
    expect(reported[0]).toBeInstanceOf(Error);
    expect((reported[0] as Error).message).toBe('cannot serialize');
    expect(values(await eventStore.read(stream, 0))).toEqual([1]);
    expect(counter.peekDomainEvents()).toEqual([]);
    expect(await snapshotStore.load(stream)).toBeNull();
  });

  it('resolves the save even when onSnapshotError itself throws', async () => {
    const { repository, eventStore } = setupWithSnapshots(1, {
      serialize: () => {
        throw new Error('cannot serialize');
      },
      onSnapshotError: () => {
        throw new Error('hook failure');
      },
    });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();

    expect(values(await eventStore.read(stream, 0))).toEqual([1]);
    expect(counter.peekDomainEvents()).toEqual([]);
  });

  it('resolves the save and produces no unhandled rejection when onSnapshotError returns a rejected promise', async () => {
    const unhandled: unknown[] = [];
    const onUnhandledRejection = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      const { repository, eventStore } = setupWithSnapshots(1, {
        serialize: () => {
          throw new Error('cannot serialize');
        },
        onSnapshotError: async () => {
          throw new Error('async hook failure');
        },
      });
      const stream = COUNTER_STREAM;
      const counter = new Counter(new UuidValueObject(ID_A));
      counter.incrementBy(1);

      await expect(repository.save(counter)).resolves.toBeUndefined();
      // Give a rejected hook promise a tick to surface as an unhandled rejection.
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(unhandled).toHaveLength(0);
      expect(values(await eventStore.read(stream, 0))).toEqual([1]);
      expect(counter.peekDomainEvents()).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
  });

  it('delivers the snapshot failure to an async onSnapshotError, which still receives the error', async () => {
    const reported: unknown[] = [];
    const { repository } = setupWithSnapshots(1, {
      serialize: () => {
        throw new Error('cannot serialize');
      },
      onSnapshotError: async (error) => {
        reported.push(error);
      },
    });
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);

    await expect(repository.save(counter)).resolves.toBeUndefined();
    // Let the async hook run to completion.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(reported).toHaveLength(1);
    expect(reported[0]).toBeInstanceOf(Error);
    expect((reported[0] as Error).message).toBe('cannot serialize');
  });

  it('stamps the snapshot takenAt from the injected clock', async () => {
    const clock = new FixedClock(new Date('2026-03-01T12:00:00Z'));
    const { repository, snapshotStore } = setupWithSnapshots(1, { clock });
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(2);

    await repository.save(counter);

    expect((await snapshotStore.load(stream))?.takenAt?.toISOString()).toBe('2026-03-01T12:00:00.000Z');
  });

  it('leaves the stored snapshot unchanged when the save is rejected by a version conflict', async () => {
    const { repository, snapshotStore } = setupWithSnapshots(1);
    const stream = COUNTER_STREAM;
    const counter = new Counter(new UuidValueObject(ID_A));
    counter.incrementBy(1);
    await repository.save(counter);
    const first = await repository.findById(new UuidValueObject(ID_A));
    const second = await repository.findById(new UuidValueObject(ID_A));
    first?.incrementBy(2);
    await repository.save(first as Counter);
    second?.incrementBy(3);

    const conflict = repository.save(second as Counter);

    await expect(conflict).rejects.toBeInstanceOf(VersionConflictException);
    expect((await snapshotStore.load(stream))?.version).toBe(2);
    expect(second?.peekDomainEvents()).toHaveLength(1);
  });
});