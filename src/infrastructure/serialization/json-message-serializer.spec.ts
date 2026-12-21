import { describe, expect, it } from 'vitest';

import type { IMessageSerializer } from '../../application/messages/message-serializer.js';
import { generateIntegrationEvent } from '../../application/events/integration-event.js';
import { EventNameRegistry } from '../../application/messages/event-name-registry.js';
import { JsonMessageSerializer } from './json-message-serializer.js';

class OrderShipped {
  static readonly EVENT_NAME = 'ORDER_SHIPPED';
}

const ORDER_SHIPPED = generateIntegrationEvent({
  name: 'ORDER_SHIPPED',
  occurredAt: new Date('2026-01-02T03:04:05.678Z'),
  payload: { orderId: 'order-1', trackingId: 't-9' },
  eventId: '0194a4c8-6b2f-7c1a-9f3e-2b8d1e0f5a6c',
  version: 2,
});

function serializerWithRegistry(): { serializer: JsonMessageSerializer; registry: EventNameRegistry } {
  const registry = new EventNameRegistry();
  registry.register(OrderShipped);
  return { serializer: new JsonMessageSerializer(registry), registry };
}

describe('JsonMessageSerializer', () => {
  it('implements the IMessageSerializer port', () => {
    const { serializer } = serializerWithRegistry();

    // Compile-time conformance check: this assignment fails typecheck if the port and the adapter diverge.
    const port: IMessageSerializer = serializer;
    expect(typeof port.serialize).toBe('function');
    expect(typeof port.deserialize).toBe('function');
  });

  it('serializes the event as JSON, with occurredAt as an ISO string', () => {
    const { serializer } = serializerWithRegistry();

    const wire = serializer.serialize(ORDER_SHIPPED);

    expect(JSON.parse(wire)).toEqual({
      eventId: ORDER_SHIPPED.eventId,
      name: 'ORDER_SHIPPED',
      version: 2,
      occurredAt: '2026-01-02T03:04:05.678Z',
      payload: { orderId: 'order-1', trackingId: 't-9' },
    });
  });

  it('round-trips: deserialize restores every field of the event', () => {
    const { serializer } = serializerWithRegistry();

    const restored = serializer.deserialize('ORDER_SHIPPED', serializer.serialize(ORDER_SHIPPED));

    expect(restored.eventId).toBe(ORDER_SHIPPED.eventId);
    expect(restored.name).toBe('ORDER_SHIPPED');
    expect(restored.version).toBe(2);
    expect(restored.occurredAt).toBeInstanceOf(Date);
    expect(restored.occurredAt.getTime()).toBe(ORDER_SHIPPED.occurredAt.getTime());
    expect(restored.payload).toEqual({ orderId: 'order-1', trackingId: 't-9' });
  });

  it('throws on deserialize when the name is not registered in the registry', () => {
    const { serializer, registry } = serializerWithRegistry();
    const wire = serializer.serialize(ORDER_SHIPPED);

    const empty = new JsonMessageSerializer(new EventNameRegistry());

    expect(() => serializer.deserialize('UNKNOWN', wire)).toThrow();
    expect(() => empty.deserialize('ORDER_SHIPPED', wire)).toThrow();
    // The registry is untouched by a failed deserialize.
    expect(registry.resolve('ORDER_SHIPPED')).toBe(OrderShipped);
  });

  it('throws on deserialize when the wire payload is not valid JSON', () => {
    const { serializer } = serializerWithRegistry();

    expect(() => serializer.deserialize('ORDER_SHIPPED', '{not json')).toThrow();
  });
});