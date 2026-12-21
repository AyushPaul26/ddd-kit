import { describe, expect, it } from 'vitest';

import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { InMemoryEventStore } from './in-memory-event-store.js';

class TestEvent extends DomainEvent {
  static readonly EVENT_NAME = 'test-event';

  readonly value: number;

  constructor(metadata: Parameters<typeof generateEventMetadata>[0], value: number) {
    super(generateEventMetadata(metadata));
    this.value = value;
  }
}

const STREAM = 'orders-1';

function event(streamVersion: number, value: number): TestEvent {
  return new TestEvent(
    {
      occurredAt: new Date('2026-12-14T00:00:00.000Z'),
      aggregateId: STREAM,
      aggregateType: 'TestAggregate',
      aggregateVersion: streamVersion,
    },
    value,
  );
}

function values(events: readonly DomainEvent[]): number[] {
  return events.map((stored) => (stored as TestEvent).value);
}

describe('InMemoryEventStore', () => {
  it('appends the first batch to an empty stream at expected version 0, stored in order at consecutive positions', () => {
    const store = new InMemoryEventStore();

    store.append(STREAM, [event(1, 1), event(2, 2)], 0);

    expect(values(store.read(STREAM, 0))).toEqual([1, 2]);
    expect(store.readAll(0).map((stored) => stored.position)).toEqual([1, 2]);
  });

  it('throws VersionConflictException when expectedVersion does not match the stored version, and the rejected append leaves the stream unchanged', () => {
    const store = new InMemoryEventStore();
    store.append(STREAM, [event(1, 1)], 0);

    let thrown: unknown;
    try {
      store.append(STREAM, [event(2, 2)], 0);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(VersionConflictException);
    expect(thrown).toMatchObject({
      code: VersionConflictException.CODE,
      expectedVersion: 0,
      actualVersion: 1,
    });
    expect(values(store.read(STREAM, 0))).toEqual([1]);
    expect(store.readAll(0)).toHaveLength(1);
  });

  it('appends the next batch when expectedVersion matches the stored version, stored after the previous ones', () => {
    const store = new InMemoryEventStore();
    store.append(STREAM, [event(1, 1)], 0);

    store.append(STREAM, [event(2, 2), event(3, 3)], 1);

    expect(values(store.read(STREAM, 0))).toEqual([1, 2, 3]);
    expect(store.readAll(0).map((stored) => stored.position)).toEqual([1, 2, 3]);
  });

  it('reads only the events at or after fromVersion, in stream order', () => {
    const store = new InMemoryEventStore();
    store.append(STREAM, [event(1, 1), event(2, 2), event(3, 3)], 0);

    expect(values(store.read(STREAM, 2))).toEqual([2, 3]);
    expect(values(store.read(STREAM, 3))).toEqual([3]);
    expect(values(store.read(STREAM, 4))).toEqual([]);
  });

  it('reads an unknown stream as empty', () => {
    const store = new InMemoryEventStore();

    expect(store.read('unknown', 0)).toEqual([]);
  });

  it('readAll returns the events of every stream in one global order, interleaved by append batch', () => {
    const store = new InMemoryEventStore();
    store.append('orders-1', [event(1, 1)], 0);
    store.append('orders-2', [event(1, 2)], 0);
    store.append('orders-1', [event(2, 3)], 1);

    const all = store.readAll(0);
    expect(all.map((stored) => (stored.event as TestEvent).value)).toEqual([1, 2, 3]);
    expect(all.map((stored) => stored.position)).toEqual([1, 2, 3]);
  });

  it('readAll skips the stored events before fromPosition', () => {
    const store = new InMemoryEventStore();
    store.append('orders-1', [event(1, 1)], 0);
    store.append('orders-2', [event(1, 2)], 0);
    store.append('orders-1', [event(2, 3)], 1);

    const from = store.readAll(2);
    expect(from.map((stored) => (stored.event as TestEvent).value)).toEqual([2, 3]);
    expect(from.map((stored) => stored.position)).toEqual([2, 3]);
    expect(store.readAll(4)).toEqual([]);
  });
});