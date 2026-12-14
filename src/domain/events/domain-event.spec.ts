import { describe, expect, it } from 'vitest';

import { DomainEvent, generateEventMetadata, type IEventMetadataInput } from './domain-event.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const INPUT: IEventMetadataInput = {
  occurredAt: OCCURRED_AT,
  aggregateId: 'aggregate-1',
  aggregateType: 'SampleAggregate',
  aggregateVersion: 2,
};

class SampleEvent extends DomainEvent {
  static readonly EVENT_NAME = 'SAMPLE_EVENT';

  constructor(metadata: IEventMetadataInput) {
    super(generateEventMetadata(metadata));
  }
}

describe('generateEventMetadata', () => {
  it('copies occurredAt and the aggregate fields from the input', () => {
    const metadata = generateEventMetadata(INPUT);

    expect(metadata.occurredAt).toBe(OCCURRED_AT);
    expect(metadata.aggregateId).toBe('aggregate-1');
    expect(metadata.aggregateType).toBe('SampleAggregate');
    expect(metadata.aggregateVersion).toBe(2);
  });

  it('defaults schemaVersion to 1, generates a correlation id and no causation id', () => {
    const metadata = generateEventMetadata(INPUT);

    expect(metadata.schemaVersion).toBe(1);
    expect(metadata.correlationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(metadata.causationId).toBeNull();
  });

  it('generates a different correlation id on each call', () => {
    expect(generateEventMetadata(INPUT).correlationId).not.toBe(generateEventMetadata(INPUT).correlationId);
  });

  it('generates a UUID v7 event id, different on each call', () => {
    const first = generateEventMetadata(INPUT);
    const second = generateEventMetadata(INPUT);

    expect(first.eventId).toMatch(UUID_V7);
    expect(second.eventId).toMatch(UUID_V7);
    expect(first.eventId).not.toBe(second.eventId);
  });

  it('keeps the overrides it is given', () => {
    expect(
      generateEventMetadata({
        ...INPUT,
        eventId: '0190a1b2-c3d4-7abc-8def-0123456789ab',
        schemaVersion: 3,
        correlationId: 'corr',
        causationId: 'cause',
      }),
    ).toEqual({
      eventId: '0190a1b2-c3d4-7abc-8def-0123456789ab',
      schemaVersion: 3,
      correlationId: 'corr',
      causationId: 'cause',
      ...INPUT,
    });
  });
});

describe('DomainEvent', () => {
  it('exposes the stable EVENT_NAME the subclass declares', () => {
    expect(SampleEvent.EVENT_NAME).toBe('SAMPLE_EVENT');
  });

  it('exposes the eight envelope fields', () => {
    const event = new SampleEvent({ ...INPUT, correlationId: 'corr', causationId: 'cause' });

    expect(event.eventId).toMatch(UUID_V7);
    expect(event.aggregateId).toBe('aggregate-1');
    expect(event.aggregateType).toBe('SampleAggregate');
    expect(event.aggregateVersion).toBe(2);
    expect(event.schemaVersion).toBe(1);
    expect(event.correlationId).toBe('corr');
    expect(event.causationId).toBe('cause');
    expect(event.occurredAt).toBe(OCCURRED_AT);
  });
});