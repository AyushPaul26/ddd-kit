import { describe, expect, it } from 'vitest';

import { generateIntegrationEvent, type IntegrationEvent } from '../../application/events/integration-event.js';
import type { IMessageConsumer, MessageHandler } from '../../application/messages/message-consumer.js';
import type { IMessagePublisher } from '../../application/messages/message-publisher.js';
import { InMemoryMessageConsumer } from './in-memory-message-consumer.js';
import { InMemoryMessagePublisher } from './in-memory-message-publisher.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

function integrationEvent(name: string): IntegrationEvent {
  return generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: { sku: name } });
}

// Compile-time conformance: each in-memory adapter implements its port.
const publisher: IMessagePublisher = new InMemoryMessagePublisher();
const consumer: IMessageConsumer = new InMemoryMessageConsumer();

describe('InMemoryMessagePublisher', () => {
  it('resolves when it publishes an event', async () => {
    await expect(publisher.publish(integrationEvent('ORDER_PLACED'))).resolves.toBeUndefined();
  });

  it('records the published event so tests and relays can observe it', async () => {
    const inMemory = new InMemoryMessagePublisher();
    const event = integrationEvent('ORDER_PLACED');

    await inMemory.publish(event);

    expect(inMemory.published).toHaveLength(1);
    expect(inMemory.published[0]).toBe(event);
  });

  it('records events in publish order, each exactly once', async () => {
    const inMemory = new InMemoryMessagePublisher();
    const first = integrationEvent('ORDER_PLACED');
    const second = integrationEvent('ORDER_CANCELLED');

    await inMemory.publish(first);
    await inMemory.publish(second);

    expect(inMemory.published).toEqual([first, second]);
  });

  it('hands out a snapshot: later records do not change an earlier one', async () => {
    const inMemory = new InMemoryMessagePublisher();
    await inMemory.publish(integrationEvent('ORDER_PLACED'));
    const snapshot = inMemory.published;

    await inMemory.publish(integrationEvent('ORDER_CANCELLED'));

    expect(snapshot).toHaveLength(1);
    expect(inMemory.published).toHaveLength(2);
  });
});

describe('InMemoryMessageConsumer', () => {
  it('delivers the event to the handler registered for its name', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const event = integrationEvent('ORDER_PLACED');
    const delivered: IntegrationEvent[] = [];
    inMemory.register('ORDER_PLACED', (received) => {
      delivered.push(received);
    });

    await expect(inMemory.deliver(event)).resolves.toBeUndefined();
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).toBe(event);
  });

  it('delivers only to the handler of the event name, never to handlers of other names', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const seen: string[] = [];
    inMemory.register('ORDER_PLACED', () => {
      seen.push('placed');
    });
    inMemory.register('ORDER_CANCELLED', () => {
      seen.push('cancelled');
    });

    await inMemory.deliver(integrationEvent('ORDER_PLACED'));

    expect(seen).toEqual(['placed']);
  });

  it('delivers nothing and resolves when no handler is registered for the event name', async () => {
    await expect(consumer.deliver(integrationEvent('ORDER_PLACED'))).resolves.toBeUndefined();
  });

  it('propagates the original error when a handler throws', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const failure = new Error('mail server down');
    inMemory.register('ORDER_PLACED', () => {
      throw failure;
    });

    await expect(inMemory.deliver(integrationEvent('ORDER_PLACED'))).rejects.toBe(failure);
  });

  it('propagates the original error when an async handler rejects', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const failure = new Error('mail server down');
    const handler: MessageHandler = async () => {
      throw failure;
    };
    inMemory.register('ORDER_PLACED', handler);

    await expect(inMemory.deliver(integrationEvent('ORDER_PLACED'))).rejects.toBe(failure);
  });

  it('keeps the registered handlers intact when a handler fails', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const failure = new Error('mail server down');
    let deliveries = 0;
    inMemory.register('ORDER_PLACED', () => {
      deliveries += 1;
      throw failure;
    });
    let cancelledSeen = false;
    inMemory.register('ORDER_CANCELLED', () => {
      cancelledSeen = true;
    });

    await expect(inMemory.deliver(integrationEvent('ORDER_PLACED'))).rejects.toBe(failure);
    // The failing handler is still registered, and the failure left the other handlers usable.
    await expect(inMemory.deliver(integrationEvent('ORDER_PLACED'))).rejects.toBe(failure);
    expect(deliveries).toBe(2);
    await expect(inMemory.deliver(integrationEvent('ORDER_CANCELLED'))).resolves.toBeUndefined();
    expect(cancelledSeen).toBe(true);
  });

  it('refuses a second, different handler for the same event name', () => {
    const inMemory = new InMemoryMessageConsumer();
    inMemory.register('ORDER_PLACED', () => undefined);

    expect(() => inMemory.register('ORDER_PLACED', () => undefined)).toThrow(
      'a handler is already registered for event name "ORDER_PLACED"',
    );
  });

  it('lets the same handler be registered again under the same name as a no-op', async () => {
    const inMemory = new InMemoryMessageConsumer();
    const handler: MessageHandler = () => undefined;
    inMemory.register('ORDER_PLACED', handler);

    expect(() => inMemory.register('ORDER_PLACED', handler)).not.toThrow();
    await expect(inMemory.deliver(integrationEvent('ORDER_PLACED'))).resolves.toBeUndefined();
  });
});