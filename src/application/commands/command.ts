import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';

/**
 * Base for every command: an intent to change state. `TResult` is what its handler returns
 * (`void` by default). The `resultType` member exists only for the type checker and is never set.
 *
 * Every command carries an `id`, a fresh UUID v7 assigned at construction: it identifies the
 * message for causation, so the events it causes and the commands it dispatches can point at it.
 */
export abstract class Command<TResult = void> {
  /** Unique id of this command, a fresh UUID v7. */
  readonly id: string = generateUuidV7();
  declare readonly resultType?: TResult;
}

/** What the handler of `TCommand` returns. */
export type CommandResult<TCommand> = TCommand extends Command<infer TResult> ? TResult : never;
