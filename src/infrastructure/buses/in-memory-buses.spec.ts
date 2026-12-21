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

  it('runs the middlewares in registration order, the first registered outermost', async () => {
    const bus = new InMemoryCommandBus();
    const log: string[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        log.push('handler');
        return 'ok';
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('a:before');
        const result = await next();
        log.push('a:after');
        return result;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('b:before');
        const result = await next();
        log.push('b:after');
        return result;
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).resolves.toBe('ok');
    expect(log).toEqual(['a:before', 'b:before', 'handler', 'b:after', 'a:after']);
  });

  it('hands each middleware the dispatched command', async () => {
    const bus = new InMemoryCommandBus();
    const command = new PlaceOrder('book');
    const seen: unknown[] = [];
    bus.register(PlaceOrder, { execute: async () => 'ok' });
    bus.use({
      handle: async (message, next) => {
        seen.push(message);
        return next();
      },
    });

    await bus.dispatch(command);
    expect(seen).toEqual([command]);
  });

  it('short-circuits when a middleware does not call next', async () => {
    const bus = new InMemoryCommandBus();
    let handled = false;
    bus.register(PlaceOrder, {
      execute: async () => {
        handled = true;
        return 'ok';
      },
    });
    bus.use({ handle: async () => 'blocked' });
    bus.use({
      handle: async (_message, next) => {
        return next();
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).resolves.toBe('blocked');
    expect(handled).toBe(false);
  });

  it('propagates what the handler throws through the middleware chain', async () => {
    const bus = new InMemoryCommandBus();
    const failure = new Error('out of stock');
    const log: string[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        throw failure;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('before');
        const result = await next();
        log.push('after');
        return result;
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).rejects.toBe(failure);
    expect(log).toEqual(['before']);
  });

  it('rejects a command with no handler even with middlewares registered', async () => {
    const bus = new InMemoryCommandBus();
    const log: string[] = [];
    bus.use({
      handle: async (message, next) => {
        log.push('before');
        const result = await next();
        log.push('after');
        return result;
      },
    });

    await expect(bus.dispatch(new CancelOrder())).rejects.toMatchObject({
      code: HandlerNotFoundException.CODE,
      message: 'No handler registered for CancelOrder',
    });
    expect(log).toEqual(['before']);
  });

  it('lets a short-circuiting middleware hide a missing handler', async () => {
    const bus = new InMemoryCommandBus();
    bus.use({ handle: async () => 'blocked' });

    await expect(bus.dispatch(new CancelOrder())).resolves.toBe('blocked');
  });

  it('lets a middleware catch and transform what the handler throws', async () => {
    const bus = new InMemoryCommandBus();
    bus.register(PlaceOrder, {
      execute: async () => {
        throw new Error('out of stock');
      },
    });
    bus.use({
      handle: async (_message, next) => {
        try {
          return await next();
        } catch {
          return 'fallback';
        }
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).resolves.toBe('fallback');
  });

  it('rejects when a middleware calls next more than once', async () => {
    const bus = new InMemoryCommandBus();
    let handled = 0;
    bus.register(PlaceOrder, {
      execute: async () => {
        handled += 1;
        return 'ok';
      },
    });
    bus.use({
      handle: async (_message, next) => {
        await next();
        return next();
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).rejects.toThrow(
      'A middleware called next() more than once',
    );
    expect(handled).toBe(1);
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

  it('rejects a query with no handler even with middlewares registered', async () => {
    const bus = new InMemoryQueryBus();
    const log: string[] = [];
    bus.use({
      handle: async (message, next) => {
        log.push('before');
        const result = await next();
        log.push('after');
        return result;
      },
    });

    await expect(bus.ask(new CountOrders())).rejects.toBeInstanceOf(HandlerNotFoundException);
    expect(log).toEqual(['before']);
  });

  it('refuses a second handler for the same query', () => {
    const bus = new InMemoryQueryBus();
    bus.register(CountOrders, { execute: async () => 1 });

    expect(() => bus.register(CountOrders, { execute: async () => 2 })).toThrow(HandlerAlreadyRegisteredException);
  });

  it('runs the middlewares in registration order, the first registered outermost', async () => {
    const bus = new InMemoryQueryBus();
    const log: string[] = [];
    bus.register(CountOrders, {
      execute: async () => {
        log.push('handler');
        return 3;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('a:before');
        const result = await next();
        log.push('a:after');
        return result;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('b:before');
        const result = await next();
        log.push('b:after');
        return result;
      },
    });

    await expect(bus.ask(new CountOrders())).resolves.toBe(3);
    expect(log).toEqual(['a:before', 'b:before', 'handler', 'b:after', 'a:after']);
  });

  it('hands each middleware the asked query', async () => {
    const bus = new InMemoryQueryBus();
    const query = new CountOrders();
    const seen: unknown[] = [];
    bus.register(CountOrders, { execute: async () => 3 });
    bus.use({
      handle: async (message, next) => {
        seen.push(message);
        return next();
      },
    });

    await bus.ask(query);
    expect(seen).toEqual([query]);
  });

  it('short-circuits when a middleware does not call next', async () => {
    const bus = new InMemoryQueryBus();
    let handled = false;
    bus.register(CountOrders, {
      execute: async () => {
        handled = true;
        return 3;
      },
    });
    bus.use({ handle: async () => 'blocked' });

    await expect(bus.ask(new CountOrders())).resolves.toBe('blocked');
    expect(handled).toBe(false);
  });

  it('propagates what the handler throws through the middleware chain', async () => {
    const bus = new InMemoryQueryBus();
    const failure = new Error('report unavailable');
    const log: string[] = [];
    bus.register(CountOrders, {
      execute: async () => {
        throw failure;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('before');
        const result = await next();
        log.push('after');
        return result;
      },
    });

    await expect(bus.ask(new CountOrders())).rejects.toBe(failure);
    expect(log).toEqual(['before']);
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

  it('runs the middlewares in registration order, the first registered outermost', async () => {
    const bus = new InMemoryEventBus();
    const log: string[] = [];
    bus.subscribe(OrderPlaced, {
      handle: async () => {
        log.push('delivered');
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('a:before');
        const result = await next();
        log.push('a:after');
        return result;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('b:before');
        const result = await next();
        log.push('b:after');
        return result;
      },
    });

    await bus.publish([new OrderPlaced('a')]);
    expect(log).toEqual(['a:before', 'b:before', 'delivered', 'b:after', 'a:after']);
  });

  it('hands each middleware the published events', async () => {
    const bus = new InMemoryEventBus();
    const events = [new OrderPlaced('a'), new OrderCancelled()];
    const seen: unknown[] = [];
    bus.use({
      handle: async (message, next) => {
        seen.push(message);
        return next();
      },
    });

    await bus.publish(events);
    expect(seen).toEqual([events]);
  });

  it('short-circuits when a middleware does not call next', async () => {
    const bus = new InMemoryEventBus();
    const seen: string[] = [];
    bus.subscribe(OrderPlaced, {
      handle: async () => {
        seen.push('delivered');
      },
    });
    bus.use({ handle: async () => undefined });

    await expect(bus.publish([new OrderPlaced('a')])).resolves.toBeUndefined();
    expect(seen).toEqual([]);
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

  it('propagates what a handler throws through the middleware chain', async () => {
    const bus = new InMemoryEventBus();
    const failure = new Error('mail server down');
    const log: string[] = [];
    bus.subscribe(OrderPlaced, {
      handle: async () => {
        throw failure;
      },
    });
    bus.use({
      handle: async (message, next) => {
        log.push('before');
        await next();
        log.push('after');
      },
    });

    await expect(bus.publish([new OrderPlaced('a')])).rejects.toBe(failure);
    expect(log).toEqual(['before']);
  });
});
