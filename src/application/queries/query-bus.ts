import type { IExecutionContext } from '../execution-context/execution-context.js';
import type { Query, QueryResult } from './query.js';

/** Port that hands a query to its only handler and returns its answer. */
export interface IQueryBus {
  /**
   * Asks `query` to its handler with `context` as the execution context of the handled message.
   * When `context` is omitted the bus derives it: the ambient handled message's correlation, user
   * and tenant with `causationId` = that message's id, or a fresh context (fresh `correlationId`,
   * the rest null) when no message is being handled.
   */
  ask<TQuery extends Query<unknown>>(query: TQuery, context?: IExecutionContext): Promise<QueryResult<TQuery>>;
}
