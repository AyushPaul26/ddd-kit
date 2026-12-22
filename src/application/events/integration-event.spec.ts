import { describe, expect, it } from 'vitest';

import { DEFAULT_INTEGRATION_EVENT_VERSION } from './default-integration-event-version.constants.js';
import {
  generateIntegrationEvent,
  type IIntegrationEventInput,
  type IntegrationEvent,
} from './integration-event.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const INPUT: IIntegrationEventInput = {
  name: 'order.submitted',
  occurredAt: OCCURRED_AT,
  payload: { orderId: 'order-1' },
};

describe('generateIntegrationEvent', () => {
  it('copies name, occurredAt and payload from the input', () => {
    const event = generateIntegrationEvent(INPUT);

    expect(event.name).toBe('order.submitted');
    expect(event.occurredAt.getTime()).toBe(OCCURRED_AT.getTime());
    expect(event.payload).toEqual({ orderId: 'order-1' });
  });

  it('defaults version to 1 and generates a UUID v7 event id, different on each call', () => {
    const first = generateIntegrationEvent(INPUT);
    const second = generateIntegrationEvent(INPUT);

    expect(first.version).toBe(DEFAULT_INTEGRATION_EVENT_VERSION);
    expect(first.version).toBe(1);
    expect(first.eventId).toMatch(UUID_V7);
    expect(second.eventId).toMatch(UUID_V7);
    expect(first.eventId).not.toBe(second.eventId);
  });

  it('keeps the overrides it is given', () => {
    expect(
      generateIntegrationEvent({
        ...INPUT,
        eventId: '0190a1b2-c3d4-7abc-8def-0123456789ab',
        version: 3,
      }),
    ).toEqual({
      eventId: '0190a1b2-c3d4-7abc-8def-0123456789ab',
      name: 'order.submitted',
      version: 3,
      occurredAt: OCCURRED_AT,
      payload: { orderId: 'order-1' },
    });
  });

  it('is an IntegrationEvent with exactly the five envelope fields', () => {
    const event: IntegrationEvent = generateIntegrationEvent(INPUT);

    expect(Object.keys(event).sort()).toEqual(['eventId', 'name', 'occurredAt', 'payload', 'version']);
  });

  it('keeps the payload by reference: the caller retains ownership', () => {
    const payload = { orderId: 'order-1' };

    expect(generateIntegrationEvent({ ...INPUT, payload }).payload).toBe(payload);
  });
});

describe('generateIntegrationEvent validation', () => {
  it('rejects a missing or non-string name', () => {
    expect(() => generateIntegrationEvent({ ...INPUT, name: undefined as unknown as string })).toThrow(TypeError);
    expect(() => generateIntegrationEvent({ ...INPUT, name: 42 as unknown as string })).toThrow(
      'generateIntegrationEvent: name must be a non-empty string',
    );
  });

  it('rejects an empty or whitespace-only name', () => {
    expect(() => generateIntegrationEvent({ ...INPUT, name: '' })).toThrow(
      'generateIntegrationEvent: name must be a non-empty string',
    );
    expect(() => generateIntegrationEvent({ ...INPUT, name: '   ' })).toThrow(
      'generateIntegrationEvent: name must be a non-empty string',
    );
  });

  it('rejects a version that is not a positive integer', () => {
    for (const version of [0, -1, 1.5, '2' as unknown as number]) {
      expect(() => generateIntegrationEvent({ ...INPUT, version })).toThrow(
        'generateIntegrationEvent: version must be a positive integer',
      );
    }
  });

  it('rejects a missing occurredAt', () => {
    expect(() => generateIntegrationEvent({ ...INPUT, occurredAt: undefined as unknown as Date })).toThrow(TypeError);
  });

  it('rejects an invalid Date occurredAt', () => {
    expect(() => generateIntegrationEvent({ ...INPUT, occurredAt: new Date('not a date') })).toThrow(
      'generateIntegrationEvent: occurredAt must be a valid Date',
    );
  });

  it('rejects a malformed explicitly provided eventId', () => {
    expect(() => generateIntegrationEvent({ ...INPUT, eventId: 'not-a-uuid' })).toThrow(
      'generateIntegrationEvent: eventId must be a well-formed UUID',
    );
  });

  it('treats an explicitly empty-string eventId as absent and generates a UUID v7', () => {
    const event = generateIntegrationEvent({ ...INPUT, eventId: '' });

    expect(event.eventId).toMatch(UUID_V7);
  });

  it('accepts any syntactically valid UUID version as an explicit eventId', () => {
    const v4 = '550e8400-e29b-41d4-a716-446655440000';

    expect(generateIntegrationEvent({ ...INPUT, eventId: v4 }).eventId).toBe(v4);
  });

  it('copies occurredAt, so later caller mutation cannot change the event', () => {
    const occurredAt = new Date('2026-01-01T00:00:00Z');
    const event = generateIntegrationEvent({ ...INPUT, occurredAt });

    occurredAt.setUTCFullYear(2030);

    expect(event.occurredAt.getTime()).toBe(new Date('2026-01-01T00:00:00Z').getTime());
  });
});