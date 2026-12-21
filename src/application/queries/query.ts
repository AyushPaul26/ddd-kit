import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';

/**
 * Base for every query: a question that changes no state. `TResult` is what its handler returns.
 * The `resultType` member exists only for the type checker and is never set.
 *
 * Every query carries an `id`, a fresh UUID v7 assigned at construction: it identifies the
 * message for causation, so the messages handled underneath it can point at it.
 */
export abstract class Query<TResult> {
  /** Unique id of this query, a fresh UUID v7. */
  readonly id: string = generateUuidV7();
  declare readonly resultType?: TResult;
}

/** What the handler of `TQuery` returns. */
export type QueryResult<TQuery> = TQuery extends Query<infer TResult> ? TResult : never;
