import { describe, expect, it } from 'vitest';

import { AggregateRoot } from './aggregate-root.js';
import { EventSourcedAggregateRoot } from './event-sourced-aggregate-root.js';
import { DomainEvent, generateEventMetadata } from '../events/domain-event.js';
import { UuidValueObject } from '../value-objects/uuid/uuid.value-object.js';

const ID_A = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

class CountedEvent extends DomainEvent {
  static readonly EVENT_NAME = 'COUNTED_EVENT';

  readonly step: number;

  constructor(step: number, aggregateVersion: number) {
    super(
      generateEventMetadata({
        occurredAt: OCCURRED_AT,
        aggregateId: ID_A,
        aggregateType: 'CounterAggregate',
        aggregateVersion,
      }),
    );
    this.step = step;
  }
}

/** Test double: a counter whose only state change is `handleChange`, one event per step. */
class CounterAggregate extends EventSourcedAggregateRoot<UuidValueObject> {
  count = 0;

  protected handleChange(event: DomainEvent): void {
    if (!(event instanceof CountedEvent)) {
      throw new Error(`Unexpected event ${event.eventId}`);
    }
    if (event.step < 0) {
      throw new Error(`Negative step ${event.step}`);
    }
    this.count += event.step;
  }
}

function newCounter(): CounterAggregate {
  return new CounterAggregate(new UuidValueObject(ID_A));
}

describe('EventSourcedAggregateRoot', () => {
  it('is an AggregateRoot (S1)', () => {
    const aggregate = newCounter();

    expect(aggregate).toBeInstanceOf(EventSourcedAggregateRoot);
    expect(aggregate).toBeInstanceOf(AggregateRoot);
    expect(aggregate.version).toBe(0);
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });

  it('apply changes the state, records the event and bumps the version (S2)', () => {
    const aggregate = newCounter();
    const first = new CountedEvent(3, 1);
    const second = new CountedEvent(4, 2);

    aggregate.apply(first);
    aggregate.apply(second);

    expect(aggregate.count).toBe(7);
    expect(aggregate.version).toBe(2);
    expect(aggregate.peekDomainEvents()).toEqual([first, second]);
  });

  it('apply leaves nothing recorded and the version untouched when handleChange throws (S2)', () => {
    const aggregate = newCounter();
    const rejected = new CountedEvent(-1, 1);

    expect(() => aggregate.apply(rejected)).toThrow('Negative step -1');

    expect(aggregate.count).toBe(0);
    expect(aggregate.version).toBe(0);
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });

  it('apply keeps the earlier successful events when a later handleChange throws (S2)', () => {
    const aggregate = newCounter();
    const accepted = new CountedEvent(2, 1);
    const rejected = new CountedEvent(-5, 2);

    aggregate.apply(accepted);
    expect(() => aggregate.apply(rejected)).toThrow('Negative step -5');

    expect(aggregate.count).toBe(2);
    expect(aggregate.version).toBe(1);
    expect(aggregate.peekDomainEvents()).toEqual([accepted]);
  });

  it('rehydrate replays the history to rebuild the state and the version, recording nothing (S3)', () => {
    const aggregate = newCounter();
    const history = [new CountedEvent(2, 1), new CountedEvent(3, 2), new CountedEvent(5, 3)];

    aggregate.rehydrate(history);

    expect(aggregate.count).toBe(10);
    expect(aggregate.version).toBe(3);
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });

  it('rehydrate sets the version to the last event aggregateVersion even when it is not the count (S3)', () => {
    const aggregate = newCounter();

    aggregate.rehydrate([new CountedEvent(7, 9)]);

    expect(aggregate.count).toBe(7);
    expect(aggregate.version).toBe(9);
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });

  it('rehydrate leaves the version at 0 and records nothing for an empty history (S3)', () => {
    const aggregate = newCounter();

    aggregate.rehydrate([]);

    expect(aggregate.count).toBe(0);
    expect(aggregate.version).toBe(0);
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });
});

describe('PRESERVE: AggregateRoot behavior is unchanged by the additive setVersion', () => {
  class BaseSample extends AggregateRoot<UuidValueObject> {
    recordSomething(event: DomainEvent): void {
      this.record(event);
    }
  }

  it('starts a fresh aggregate at version 0 and keeps the reconstituted version', () => {
    expect(new BaseSample(new UuidValueObject(ID_A)).version).toBe(0);
    expect(new BaseSample(new UuidValueObject(ID_A), 3).version).toBe(3);
  });

  it('records, peeks without draining and clears the buffer exactly as before', () => {
    const aggregate = new BaseSample(new UuidValueObject(ID_A));
    const event = new CountedEvent(1, 1);

    aggregate.recordSomething(event);
    expect(aggregate.peekDomainEvents()).toEqual([event]);
    expect(aggregate.peekDomainEvents()).toEqual([event]);

    aggregate.clearDomainEvents();
    expect(aggregate.peekDomainEvents()).toEqual([]);
  });
});