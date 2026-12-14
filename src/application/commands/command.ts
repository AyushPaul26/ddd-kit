/**
 * Base for every command: an intent to change state. `TResult` is what its handler returns
 * (`void` by default). The `resultType` member exists only for the type checker and is never set.
 */
export abstract class Command<TResult = void> {
  declare readonly resultType?: TResult;
}

/** What the handler of `TCommand` returns. */
export type CommandResult<TCommand> = TCommand extends Command<infer TResult> ? TResult : never;
