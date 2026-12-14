/**
 * Base for every query: a question that changes no state. `TResult` is what its handler returns.
 * The `resultType` member exists only for the type checker and is never set.
 */
export abstract class Query<TResult> {
  declare readonly resultType?: TResult;
}

/** What the handler of `TQuery` returns. */
export type QueryResult<TQuery> = TQuery extends Query<infer TResult> ? TResult : never;
