import type { IEventBus } from '../../application/events/event-bus.js';
import type { IEventHandler } from '../../application/events/event-handler.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import type { DomainEvent } from '../../domain/events/domain-event.js';
import type { MessageType } from './message-type.js';
import { runWithMiddlewares } from './middleware-chain.js';

/**
 * Event bus for one process. Routes by the exact class of the event. Delivers the events in order,
 * and each one to its handlers in subscription order, one at a time. The first handler that throws
 * stops the delivery and its error propagates to the caller.
 */
export class InMemoryEventBus implements IEventBus {
  private readonly handlers = new Map<MessageType<DomainEvent>, IEventHandler<DomainEvent>[]>();
  private readonly middlewares: IBusMiddleware<readonly DomainEvent[], unknown>[] = [];

  /** Adds a middleware that wraps every publish. First registered runs first. */
  use(middleware: IBusMiddleware<readonly DomainEvent[], unknown>): void {
    this.middlewares.push(middleware);
  }

  subscribe<TEvent extends DomainEvent>(type: MessageType<TEvent>, handler: IEventHandler<TEvent>): void {
    const handlers = this.handlers.get(type) ?? [];
    handlers.push(handler as IEventHandler<DomainEvent>);
    this.handlers.set(type, handlers);
  }

  async publish(events: readonly DomainEvent[]): Promise<void> {
    const invoke = async (): Promise<void> => {
      for (const event of events) {
        const handlers = this.handlers.get(event.constructor as MessageType<DomainEvent>) ?? [];
        for (const handler of handlers) {
          await handler.handle(event);
        }
      }
    };
    await runWithMiddlewares(this.middlewares, events, invoke);
  }
}
