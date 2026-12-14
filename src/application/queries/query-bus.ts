import type { Query, QueryResult } from './query.js';

/** Port that hands a query to its only handler and returns its answer. */
export interface IQueryBus {
  ask<TQuery extends Query<unknown>>(query: TQuery): Promise<QueryResult<TQuery>>;
}
