import type { Query, QueryResult } from './query.js';

/** Answers one query type. Each query type has exactly one handler. Fails by throwing. */
export interface IQueryHandler<TQuery extends Query<unknown>> {
  execute(query: TQuery): Promise<QueryResult<TQuery>>;
}
