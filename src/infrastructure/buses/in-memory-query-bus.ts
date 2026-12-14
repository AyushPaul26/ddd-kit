import type { Query, QueryResult } from '../../application/queries/query.js';
import type { IQueryBus } from '../../application/queries/query-bus.js';
import type { IQueryHandler } from '../../application/queries/query-handler.js';
import { HandlerAlreadyRegisteredException } from './handler-already-registered.exception.js';
import { HandlerNotFoundException } from './handler-not-found.exception.js';
import type { MessageType } from './message-type.js';

/** Query bus for one process. Routes by the exact class of the query. */
export class InMemoryQueryBus implements IQueryBus {
  private readonly handlers = new Map<MessageType<Query<unknown>>, IQueryHandler<Query<unknown>>>();

  /** Throws `HandlerAlreadyRegisteredException` when the query class already has a handler. */
  register<TQuery extends Query<unknown>>(type: MessageType<TQuery>, handler: IQueryHandler<TQuery>): void {
    if (this.handlers.has(type)) throw new HandlerAlreadyRegisteredException(type.name);
    this.handlers.set(type, handler as IQueryHandler<Query<unknown>>);
  }

  /** Rejects with `HandlerNotFoundException` when no handler is registered for the query's class. */
  async ask<TQuery extends Query<unknown>>(query: TQuery): Promise<QueryResult<TQuery>> {
    const type = query.constructor as MessageType<TQuery>;
    const handler = this.handlers.get(type);
    if (handler === undefined) throw new HandlerNotFoundException(type.name);
    return (await handler.execute(query)) as QueryResult<TQuery>;
  }
}
