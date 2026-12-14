import { describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import { Query } from '../../application/queries/query.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { HandlerAlreadyRegisteredException } from './handler-already-registered.exception.js';
import { HandlerNotFoundException } from './handler-not-found.exception.js';
import { InMemoryCommandBus } from './in-memory-command-bus.js';
import { InMemoryEventBus } from './in-memory-event-bus.js';
import { InMemoryQueryBus } from './in-memory-query-bus.js';

class PlaceOrder extends Command<string> {
  constructor(readonly sku: string) {
    super();
  }
}

class CancelOrder extends Command {}

class CountOrders extends Query<number> {}

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

class OrderPlaced extends DomainEvent {
  static readonly EVENT_NAME = 'ORDER_PLACED';

  constructor(readonly sku: string) {
    super(
      generateEventMetadata({
        occurredAt: OCCURRED_AT,
        aggregateId: 'order-1',
        aggregateType: 'Order',
        aggregateVersion: 1,
      }),
    );
  }
}

class OrderCancelled extends DomainEvent {
  static readonly EVENT_NAME = 'ORDER_CANCELLED';

  constructor() {
    super(
      generateEventMetadata({
        occurredAt: OCCURRED_AT,
        aggregateId: 'order-1',
        aggregateType: 'Order',
        aggregateVersion: 1,
      }),
    );
  }
}

describe('InMemoryCommandBus', () => {
  it('hands the command to its handler and returns what the handler returns', async () => {
    const bus = new InMemoryCommandBus();
    bus.register(PlaceOrder, { execute: async (command) => `order-for-${command.sku}` });

    await expect(bus.dispatch(new PlaceOrder('book'))).resolves.toBe('order-for-book');
  });

  it('rejects a command with no handler', async () => {
    const bus = new InMemoryCommandBus();

    await expect(bus.dispatch(new CancelOrder())).rejects.toMatchObject({
      code: HandlerNotFoundException.CODE,
      message: 'No handler registered for CancelOrder',
    });
  });

  it('refuses a second handler for the same command', () => {
    const bus = new InMemoryCommandBus();
    bus.register(CancelOrder, { execute: async () => undefined });

    expect(() => bus.register(CancelOrder, { execute: async () => undefined })).toThrow(
      HandlerAlreadyRegisteredException,
    );
  });

  it('propagates what the handler throws', async () => {
    const bus = new InMemoryCommandBus();
    const failure = new Error('out of stock');
    bus.register(PlaceOrder, {
      execute: async () => {
        throw failure;
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).rejects.toBe(failure);
  });
});

describe('InMemoryQueryBus', () => {
  it('hands the query to its handler and returns its answer', async () => {
    const bus = new InMemoryQueryBus();
    bus.register(CountOrders, { execute: async () => 3 });

    await expect(bus.ask(new CountOrders())).resolves.toBe(3);
  });

  it('rejects a query with no handler', async () => {
    await expect(new InMemoryQueryBus().ask(new CountOrders())).rejects.toBeInstanceOf(HandlerNotFoundException);
  });

  it('refuses a second handler for the same query', () => {
    const bus = new InMemoryQueryBus();
    bus.register(CountOrders, { execute: async () => 1 });

    expect(() => bus.register(CountOrders, { execute: async () => 2 })).toThrow(HandlerAlreadyRegisteredException);
  });
});

describe('InMemoryEventBus', () => {
  it('delivers each event to every handler of its type, in order', async () => {
    const bus = new InMemoryEventBus();
    const seen: string[] = [];
    bus.subscribe(OrderPlaced, {
      handle: async (event) => {
        seen.push(`first:${event.sku}`);
      },
    });
    bus.subscribe(OrderPlaced, {
      handle: async (event) => {
        seen.push(`second:${event.sku}`);
      },
    });
    bus.subscribe(OrderCancelled, {
      handle: async () => {
        seen.push('cancelled');
      },
    });

    await bus.publish([new OrderPlaced('a'), new OrderCancelled(), new OrderPlaced('b')]);

    expect(seen).toEqual(['first:a', 'second:a', 'cancelled', 'first:b', 'second:b']);
  });

  it('accepts events nobody handles', async () => {
    await expect(new InMemoryEventBus().publish([new OrderCancelled()])).resolves.toBeUndefined();
  });

  it('stops at the first handler that throws and propagates its error', async () => {
    const bus = new InMemoryEventBus();
    const failure = new Error('mail server down');
    const seen: string[] = [];
    bus.subscribe(OrderPlaced, {
      handle: async () => {
        throw failure;
      },
    });
    bus.subscribe(OrderPlaced, {
      handle: async () => {
        seen.push('second');
      },
    });

    await expect(bus.publish([new OrderPlaced('a')])).rejects.toBe(failure);
    expect(seen).toEqual([]);
  });
});
