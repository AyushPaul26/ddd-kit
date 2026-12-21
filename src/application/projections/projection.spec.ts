import { describe, expect, it } from 'vitest';

import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import type { IStoredEvent } from '../../domain/events/event-store.js';
import type { IProjection } from './projection.js';

class TestEvent extends DomainEvent {
  static readonly EVENT_NAME = 'test-event';

  constructor(metadata: Parameters<typeof generateEventMetadata>[0]) {
    super(generateEventMetadata(metadata));
  }
}

function event(aggregateType: string): TestEvent {
  return new TestEvent({
    occurredAt: new Date('2026-12-14T00:00:00.000Z'),
    aggregateId: `${aggregateType}-1`,
    aggregateType,
    aggregateVersion: 1,
  });
}

function stored(position: number, event: DomainEvent): IStoredEvent {
  return { event, position };
}

/**
 * The reference implementation the contract documents: a read model that counts the events by
 * aggregate type. The checkpoint is the highest `readAll` position consumed.
 */
class CountProjection implements IProjection {
  readonly counts = new Map<string, number>();
  checkpoint = 0;

  project(events: readonly IStoredEvent[]): void {
    for (const { event, position } of events) {
      this.counts.set(event.aggregateType, (this.counts.get(event.aggregateType) ?? 0) + 1);
      this.checkpoint = Math.max(this.checkpoint, position);
    }
  }

  rebuild(): void {
    this.counts.clear();
    this.checkpoint = 0;
  }
}

describe('IProjection', () => {
  it('starts at checkpoint 0 and consuming a batch advances the checkpoint to the highest position consumed, updating the read model', () => {
    const projection = new CountProjection();
    expect(projection.checkpoint).toBe(0);
    expect(projection.counts.size).toBe(0);

    projection.project([
      stored(1, event('orders')),
      stored(2, event('invoices')),
      stored(3, event('orders')),
    ]);

    expect(projection.checkpoint).toBe(3);
    expect(projection.counts).toEqual(
      new Map([
        ['orders', 2],
        ['invoices', 1],
      ]),
    );
  });

  it('resumes from the checkpoint: the next consume reads from the last position and does not re-process the events already consumed', () => {
    const projection = new CountProjection();
    projection.project([stored(1, event('orders')), stored(2, event('orders'))]);

    // The consumption resumes at `readAll(projection.checkpoint)`, so only the events after the
    // checkpoint arrive; the events already consumed are not processed again.
    projection.project([stored(3, event('invoices')), stored(4, event('orders'))]);

    expect(projection.checkpoint).toBe(4);
    expect(projection.counts).toEqual(
      new Map([
        ['orders', 3],
        ['invoices', 1],
      ]),
    );
  });

  it('rebuild clears the read model and resets the checkpoint to 0', () => {
    const projection = new CountProjection();
    projection.project([stored(1, event('orders')), stored(2, event('invoices'))]);

    projection.rebuild();

    expect(projection.checkpoint).toBe(0);
    expect(projection.counts.size).toBe(0);
  });

  it('after a partial consumption, the rebuild reads the whole stream from position 0 without losing the earlier events', () => {
    const projection = new CountProjection();
    projection.project([stored(1, event('orders'))]);

    projection.rebuild();
    projection.project([
      stored(1, event('orders')),
      stored(2, event('invoices')),
      stored(3, event('orders')),
      stored(4, event('invoices')),
    ]);

    expect(projection.checkpoint).toBe(4);
    expect(projection.counts).toEqual(
      new Map([
        ['orders', 2],
        ['invoices', 2],
      ]),
    );
  });
});