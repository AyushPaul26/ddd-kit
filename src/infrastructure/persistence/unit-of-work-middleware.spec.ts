import { describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import { InMemoryCommandBus } from '../buses/in-memory-command-bus.js';
import { InMemoryUnitOfWork } from './in-memory-unit-of-work.js';
import { UnitOfWorkCommandBusMiddleware } from './unit-of-work-middleware.js';

class PlaceOrder extends Command<string> {
  constructor(readonly sku: string) {
    super();
  }
}

describe('UnitOfWorkCommandBusMiddleware', () => {
  it('runs the handler inside the unit of work and commits its changes when the command succeeds', async () => {
    const uow = new InMemoryUnitOfWork();
    const bus = new InMemoryCommandBus();
    bus.use(new UnitOfWorkCommandBusMiddleware(uow));
    const log: string[] = [];
    bus.register(PlaceOrder, {
      execute: async () => {
        // registerChange only works inside a running work: this proves the handler runs inside uow.run.
        uow.registerChange(() => log.push('commit'));
        log.push('handler');
        return 'order-1';
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).resolves.toBe('order-1');
    expect(log).toEqual(['handler', 'commit']);
  });

  it('discards the changes the handler registered when it throws, and propagates the error unchanged', async () => {
    const uow = new InMemoryUnitOfWork();
    const bus = new InMemoryCommandBus();
    bus.use(new UnitOfWorkCommandBusMiddleware(uow));
    const log: string[] = [];
    const failure = new Error('out of stock');
    bus.register(PlaceOrder, {
      execute: async () => {
        uow.registerChange(() => log.push('commit'));
        throw failure;
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'))).rejects.toBe(failure);
    expect(log).toEqual([]);
  });

  it('leaves commands dispatched without the middleware untouched', async () => {
    const uow = new InMemoryUnitOfWork();
    const bus = new InMemoryCommandBus();
    bus.use(new UnitOfWorkCommandBusMiddleware(uow));
    const plain = new InMemoryCommandBus();
    const log: string[] = [];
    plain.register(PlaceOrder, {
      execute: async () => {
        log.push('handler');
        return 'order-2';
      },
    });

    await expect(plain.dispatch(new PlaceOrder('book'))).resolves.toBe('order-2');
    expect(log).toEqual(['handler']);
    // The unit of work never opened a scope for the plain bus: registering outside a work still throws.
    expect(() => uow.registerChange(() => undefined)).toThrow();
  });
});