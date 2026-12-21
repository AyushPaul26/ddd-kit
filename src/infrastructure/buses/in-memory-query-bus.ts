import type { Query, QueryResult } from '../../application/queries/query.js';
import type { IQueryBus } from '../../application/queries/query-bus.js';
import type { IQueryHandler } from '../../application/queries/query-handler.js';
import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import { runWithMessage } from '../../application/execution-context/execution-context-store.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import { HandlerAlreadyRegisteredException } from './handler-already-registered.exception.js';
import { HandlerNotFoundException } from './handler-not-found.exception.js';
import type { MessageType } from './message-type.js';
import { runWithMiddlewares } from './middleware-chain.js';
import { resolveContext } from './resolve-context.js';

/** Query bus for one process. Routes by the exact class of the query. */
export class InMemoryQueryBus implements IQueryBus {
  private readonly handlers = new Map<MessageType<Query<unknown>>, IQueryHandler<Query<unknown>>>();
  private readonly middlewares: IBusMiddleware<Query<unknown>, unknown>[] = [];

  /** Adds a middleware that wraps every ask. First registered runs first. */
  use(middleware: IBusMiddleware<Query<unknown>, unknown>): void {
    this.middlewares.push(middleware);
  }

  /** Throws `HandlerAlreadyRegisteredException` when the query class already has a handler. */
  register<TQuery extends Query<unknown>>(type: MessageType<TQuery>, handler: IQueryHandler<TQuery>): void {
    if (this.handlers.has(type)) throw new HandlerAlreadyRegisteredException(type.name);
    this.handlers.set(type, handler as IQueryHandler<Query<unknown>>);
  }

  /**
   * Rejects with `HandlerNotFoundException` when no handler is registered for the query's class.
   * The optional `context` travels as the execution context of the handled message; when omitted
   * the bus derives it (see `resolveContext`). Middlewares and the handler read the ambient
   * handled message through `currentHandledMessage()` / `currentExecutionContext()`.
   */
  async ask<TQuery extends Query<unknown>>(
    query: TQuery,
    context?: IExecutionContext,
  ): Promise<QueryResult<TQuery>> {
    const effective = resolveContext(context);
    const invoke = async (): Promise<unknown> => {
      const type = query.constructor as MessageType<Query<unknown>>;
      const handler = this.handlers.get(type);
      if (handler === undefined) throw new HandlerNotFoundException(type.name);
      return handler.execute(query);
    };
    const handled = { context: effective, messageId: query.id };
    return (await runWithMessage(handled, () => runWithMiddlewares(this.middlewares, query, invoke))) as QueryResult<TQuery>;
  }
}
