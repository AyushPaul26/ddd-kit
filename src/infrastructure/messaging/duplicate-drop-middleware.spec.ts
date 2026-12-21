import { describe, expect, it } from 'vitest';

import { generateIntegrationEvent, type IntegrationEvent } from '../../application/events/integration-event.js';
import type { IInbox } from '../../application/messages/inbox.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import { runWithMiddlewares } from '../buses/middleware-chain.js';
import { InMemoryInbox } from './in-memory-inbox.js';
import { InMemoryMessageConsumer } from './in-memory-message-consumer.js';
import { DuplicateDropEventBusMiddleware } from './duplicate-drop-middleware.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

function integrationEvent(name: string): IntegrationEvent {
  return generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: { sku: name } });
}

// Compile-time conformance: the middleware implements the bus middleware contract.
const conformanceInbox = new InMemoryInbox();
const conformanceMiddleware: IBusMiddleware<IntegrationEvent, unknown> =
  new DuplicateDropEventBusMiddleware(conformanceInbox);

describe('DuplicateDropEventBusMiddleware', () => {
  it('implements the IBusMiddleware contract', () => {
    expect(conformanceMiddleware).toBeDefined();
  });

  it('drops a message whose eventId was already processed and never invokes the handler', async () => {
    const inbox = new InMemoryInbox();
    const event = integrationEvent('ORDER_PLACED');
    await inbox.markProcessed(event.eventId);
    const log: string[] = [];

    const result = await runWithMiddlewares([new DuplicateDropEventBusMiddleware(inbox)], event, async () => {
      log.push('handler');
    });

    expect(result).toBeUndefined();
    expect(log).toEqual([]);
  });

  it('passes a fresh message through, propagates the handler result and marks the eventId once it succeeds', async () => {
    const inbox = new InMemoryInbox();
    const event = integrationEvent('ORDER_PLACED');
    const log: string[] = [];

    const result = await runWithMiddlewares([new DuplicateDropEventBusMiddleware(inbox)], event, async () => {
      log.push('handler');
      return 'delivered';
    });

    expect(result).toBe('delivered');
    expect(log).toEqual(['handler']);
    await expect(inbox.isProcessed(event.eventId)).resolves.toBe(true);
  });

  it('propagates a failing handler unchanged and leaves the eventId unmarked, so a redelivery retries it', async () => {
    const inbox = new InMemoryInbox();
    const event = integrationEvent('ORDER_PLACED');
    const failure = new Error('handler failed');

    await expect(
      runWithMiddlewares([new DuplicateDropEventBusMiddleware(inbox)], event, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    await expect(inbox.isProcessed(event.eventId)).resolves.toBe(false);
  });

  it('propagates a rejecting isProcessed unchanged and never invokes the handler', async () => {
    const failure = new Error('inbox read failed');
    const inbox: IInbox = {
      isProcessed: async () => {
        throw failure;
      },
      markProcessed: async () => {},
    };
    const event = integrationEvent('ORDER_PLACED');
    const log: string[] = [];

    await expect(
      runWithMiddlewares([new DuplicateDropEventBusMiddleware(inbox)], event, async () => {
        log.push('handler');
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual([]);
  });

  it('propagates a rejecting markProcessed after handler success and leaves the eventId unprocessed, so a redelivery runs the handler again', async () => {
    const failure = new Error('inbox write failed');
    const inner = new InMemoryInbox();
    const inbox: IInbox = {
      isProcessed: (eventId) => inner.isProcessed(eventId),
      markProcessed: async () => {
        throw failure;
      },
    };
    const middleware = new DuplicateDropEventBusMiddleware(inbox);
    const event = integrationEvent('ORDER_PLACED');
    const log: string[] = [];
    const handler = async (): Promise<void> => {
      log.push('handler');
    };

    await expect(runWithMiddlewares([middleware], event, handler)).rejects.toBe(failure);
    await expect(inner.isProcessed(event.eventId)).resolves.toBe(false);

    await expect(runWithMiddlewares([middleware], event, handler)).rejects.toBe(failure);
    expect(log).toEqual(['handler', 'handler']);
  });

  it('drops the duplicate on a real consumer delivery path: the registered handler runs once across two deliveries', async () => {
    const inbox = new InMemoryInbox();
    const consumer = new InMemoryMessageConsumer();
    const middleware = new DuplicateDropEventBusMiddleware(inbox);
    const event = integrationEvent('ORDER_PLACED');
    const log: string[] = [];
    consumer.register(event.name, async () => {
      log.push('handler');
    });

    const deliver = (): Promise<unknown> =>
      runWithMiddlewares([middleware], event, () => consumer.deliver(event));

    await deliver();
    await deliver();

    expect(log).toEqual(['handler']);
    await expect(inbox.isProcessed(event.eventId)).resolves.toBe(true);
  });

  it('drops the second delivery of the same event: at-least-once redelivery runs the handler once', async () => {
    const inbox = new InMemoryInbox();
    const middleware = new DuplicateDropEventBusMiddleware(inbox);
    const event = integrationEvent('ORDER_PLACED');
    const log: string[] = [];
    const handler = async (): Promise<void> => {
      log.push('handler');
    };

    await runWithMiddlewares([middleware], event, handler);
    await runWithMiddlewares([middleware], event, handler);

    expect(log).toEqual(['handler']);
  });
});