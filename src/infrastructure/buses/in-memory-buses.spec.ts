import { describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import type { IExecutionContext, IHandledMessage } from '../../application/execution-context/execution-context.js';
import {
  configureExecutionContextStore,
  currentExecutionContext,
  currentHandledMessage,
  runWithMessage,
} from '../../application/execution-context/execution-context-store.js';
import { Query } from '../../application/queries/query.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { AsyncLocalStorageExecutionContextStore } from '../execution-context/async-local-storage-execution-context-store.js';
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

  it('runs the handler with the explicit context as the ambient handled message', async () => {
    const bus = new InMemoryCommandBus();
    const command = new PlaceOrder('book');
    const context: IExecutionContext = {
      correlationId: 'corr-explicit',
      causationId: 'cause-1',
      userId: 'user-1',
      tenantId: 'tenant-1',
    };
    let seenContext: IExecutionContext | undefined;
    let seenMessage: IHandledMessage | undefined;
    bus.register(PlaceOrder, {
      execute: async () => {
        seenContext = currentExecutionContext();
        seenMessage = currentHandledMessage();
        return 'ok';
      },
    });

    await bus.dispatch(command, context);

    expect(seenContext).toEqual(context);
    expect(seenMessage).toEqual({ context, messageId: command.id });
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('uses the explicit context even when another message is ambient', async () => {
    const bus = new InMemoryCommandBus();
    const context: IExecutionContext = {
      correlationId: 'corr-explicit',
      causationId: null,
      userId: null,
      tenantId: null,
    };
    const ambient: IHandledMessage = {
      context: { correlationId: 'corr-ambient', causationId: null, userId: 'user-1', tenantId: 'tenant-1' },
      messageId: 'outer-message',
    };
    let seenContext: IExecutionContext | undefined;
    bus.register(PlaceOrder, {
      execute: async () => {
        seenContext = currentExecutionContext();
        return 'ok';
      },
    });

    await runWithMessage(ambient, () => bus.dispatch(new PlaceOrder('book'), context));

    expect(seenContext).toEqual(context);
  });

  it('derives the context from the ambient handled message when none is given', async () => {
    const bus = new InMemoryCommandBus();
    const ambient: IHandledMessage = {
      context: { correlationId: 'corr-ambient', causationId: 'cause-outer', userId: 'user-1', tenantId: 'tenant-1' },
      messageId: 'outer-message',
    };
    let seenContext: IExecutionContext | undefined;
    bus.register(PlaceOrder, {
      execute: async () => {
        seenContext = currentExecutionContext();
        return 'ok';
      },
    });

    await runWithMessage(ambient, () => bus.dispatch(new PlaceOrder('book')));

    expect(seenContext).toEqual({
      correlationId: 'corr-ambient',
      causationId: 'outer-message',
      userId: 'user-1',
      tenantId: 'tenant-1',
    });
  });

  it('derives a fresh context when no message is being handled', async () => {
    const bus = new InMemoryCommandBus();
    const seen: (IExecutionContext | undefined)[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        seen.push(currentExecutionContext());
        return 'ok';
      },
    });

    await bus.dispatch(new PlaceOrder('a'));
    await bus.dispatch(new PlaceOrder('b'));

    expect(seen).toHaveLength(2);
    for (const context of seen) {
      expect(context).toMatchObject({ causationId: null, userId: null, tenantId: null });
      expect(context?.correlationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(seen[0]?.correlationId).not.toBe(seen[1]?.correlationId);
  });

  it('makes the handled message visible to middlewares and the handler, and clears it afterwards', async () => {
    const bus = new InMemoryCommandBus();
    const command = new PlaceOrder('book');
    const seenMessageIds: (string | null | undefined)[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        seenMessageIds.push(currentHandledMessage()?.messageId);
        return 'ok';
      },
    });
    bus.use({
      handle: async (_message, next) => {
        seenMessageIds.push(currentHandledMessage()?.messageId);
        return next();
      },
    });

    await bus.dispatch(command);

    expect(seenMessageIds).toEqual([command.id, command.id]);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('inherits the correlation and points causation at the outer command when a handler dispatches another command', async () => {
    const bus = new InMemoryCommandBus();
    const command = new PlaceOrder('book');
    let outerCorrelationId: string | undefined;
    let innerContext: IExecutionContext | undefined;
    bus.register(CancelOrder, {
      execute: async () => {
        innerContext = currentExecutionContext();
        return undefined;
      },
    });
    bus.register(PlaceOrder, {
      execute: async () => {
        outerCorrelationId = currentExecutionContext()?.correlationId;
        await bus.dispatch(new CancelOrder());
        return 'ok';
      },
    });

    await bus.dispatch(command);

    expect(outerCorrelationId).toBeDefined();
    expect(innerContext).toMatchObject({ correlationId: outerCorrelationId, causationId: command.id });
  });

  // Last in this block on purpose: it swaps the global store and never restores it, the way a composition root does.
  it('keeps concurrent dispatches on the configured store apart, each deriving from its own message', async () => {
    configureExecutionContextStore(new AsyncLocalStorageExecutionContextStore());
    const bus = new InMemoryCommandBus();
    const seen: { correlationId: string | undefined; causationId: string | null | undefined }[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        seen.push({
          correlationId: currentExecutionContext()?.correlationId,
          causationId: currentHandledMessage()?.context.causationId,
        });
        return 'ok';
      },
    });

    const results = await Promise.all([
      bus.dispatch(new PlaceOrder('book'), { correlationId: 'corr-a', causationId: null, userId: 'user-a', tenantId: 'tenant-a' }),
      bus.dispatch(new PlaceOrder('pen'), { correlationId: 'corr-b', causationId: null, userId: 'user-b', tenantId: 'tenant-b' }),
    ]);

    expect(results).toEqual(['ok', 'ok']);
    expect(seen).toContainEqual({ correlationId: 'corr-a', causationId: null });
    expect(seen).toContainEqual({ correlationId: 'corr-b', causationId: null });
    expect(currentHandledMessage()).toBeUndefined();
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

  it('runs the handler with the explicit context as the ambient handled message', async () => {
    const bus = new InMemoryQueryBus();
    const query = new CountOrders();
    const context: IExecutionContext = {
      correlationId: 'corr-explicit',
      causationId: 'cause-1',
      userId: 'user-1',
      tenantId: null,
    };
    let seenMessage: IHandledMessage | undefined;
    bus.register(CountOrders, {
      execute: async () => {
        seenMessage = currentHandledMessage();
        return 3;
      },
    });

    await bus.ask(query, context);

    expect(seenMessage).toEqual({ context, messageId: query.id });
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('derives the context from the ambient handled message when none is given', async () => {
    const bus = new InMemoryQueryBus();
    const ambient: IHandledMessage = {
      context: { correlationId: 'corr-ambient', causationId: null, userId: 'user-1', tenantId: 'tenant-1' },
      messageId: 'outer-message',
    };
    let seenContext: IExecutionContext | undefined;
    bus.register(CountOrders, {
      execute: async () => {
        seenContext = currentExecutionContext();
        return 3;
      },
    });

    await runWithMessage(ambient, () => bus.ask(new CountOrders()));

    expect(seenContext).toEqual({
      correlationId: 'corr-ambient',
      causationId: 'outer-message',
      userId: 'user-1',
      tenantId: 'tenant-1',
    });
  });

  it('derives a fresh context when no message is being handled', async () => {
    const bus = new InMemoryQueryBus();
    let seenContext: IExecutionContext | undefined;
    bus.register(CountOrders, {
      execute: async () => {
        seenContext = currentExecutionContext();
        return 3;
      },
    });

    await bus.ask(new CountOrders());

    expect(seenContext).toMatchObject({ causationId: null, userId: null, tenantId: null });
    expect(seenContext?.correlationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('makes the handled message visible to middlewares and the handler, and clears it afterwards', async () => {
    const bus = new InMemoryQueryBus();
    const query = new CountOrders();
    const seenMessageIds: (string | null | undefined)[] = [];
    bus.register(CountOrders, {
      execute: async () => {
        seenMessageIds.push(currentHandledMessage()?.messageId);
        return 3;
      },
    });
    bus.use({
      handle: async (_message, next) => {
        seenMessageIds.push(currentHandledMessage()?.messageId);
        return next();
      },
    });

    await bus.ask(query);

    expect(seenMessageIds).toEqual([query.id, query.id]);
    expect(currentHandledMessage()).toBeUndefined();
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
