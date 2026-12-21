import { describe, expect, expectTypeOf, it } from 'vitest';

import { DomainEvent, generateEventMetadata } from '../domain/events/domain-event.js';
import { Command, type CommandResult } from './commands/command.js';
import type { ICommandBus } from './commands/command-bus.js';
import type { ICommandHandler } from './commands/command-handler.js';
import type { IEventBus } from './events/event-bus.js';
import type { IEventHandler } from './events/event-handler.js';
import { Query, type QueryResult } from './queries/query.js';
import type { IQueryBus } from './queries/query-bus.js';
import type { IQueryHandler } from './queries/query-handler.js';

class RenameOrder extends Command {
  constructor(readonly name: string) {
    super();
  }
}

class PlaceOrder extends Command<string> {}

class CountOrders extends Query<number> {}

class OrderPlaced extends DomainEvent {
  static readonly EVENT_NAME = 'ORDER_PLACED';

  constructor() {
    super(
      generateEventMetadata({
        occurredAt: new Date('2026-01-01T00:00:00Z'),
        aggregateId: 'order-1',
        aggregateType: 'Order',
        aggregateVersion: 1,
      }),
    );
  }
}

describe('Command', () => {
  it('returns void unless it declares a result', () => {
    expectTypeOf<CommandResult<RenameOrder>>().toEqualTypeOf<void>();
    expectTypeOf<CommandResult<PlaceOrder>>().toEqualTypeOf<string>();
  });

  it('carries its id and its payload, and no runtime result field', () => {
    expect(Object.keys(new RenameOrder('a'))).toEqual(['id', 'name']);
  });

  it('gives every command a unique id, a fresh uuid v7', () => {
    const first = new RenameOrder('a');
    const second = new RenameOrder('a');

    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('types the handler and the bus with the result of the command', () => {
    expectTypeOf<ICommandHandler<PlaceOrder>['execute']>().returns.toEqualTypeOf<Promise<string>>();
    expectTypeOf<ReturnType<ICommandBus['dispatch']>>().toEqualTypeOf<Promise<unknown>>();
    const dispatch = (bus: ICommandBus) => bus.dispatch(new PlaceOrder());
    expectTypeOf(dispatch).returns.toEqualTypeOf<Promise<string>>();
  });
});

describe('Query', () => {
  it('types the handler and the bus with the result of the query', () => {
    expectTypeOf<QueryResult<CountOrders>>().toEqualTypeOf<number>();
    expectTypeOf<IQueryHandler<CountOrders>['execute']>().returns.toEqualTypeOf<Promise<number>>();
    const ask = (bus: IQueryBus) => bus.ask(new CountOrders());
    expectTypeOf(ask).returns.toEqualTypeOf<Promise<number>>();
    expect(Object.keys(new CountOrders())).toEqual(['id']);
  });

  it('gives every query a unique id, a fresh uuid v7', () => {
    const first = new CountOrders();
    const second = new CountOrders();

    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('events', () => {
  it('handles one event type and publishes a batch of domain events', () => {
    expectTypeOf<IEventHandler<OrderPlaced>['handle']>().parameter(0).toEqualTypeOf<OrderPlaced>();
    expectTypeOf<IEventBus['publish']>().parameter(0).toEqualTypeOf<readonly DomainEvent[]>();
  });
});
