import type { IExecutionContext } from '../execution-context/execution-context.js';
import type { Command, CommandResult } from './command.js';

/** Port that hands a command to its only handler and returns what the handler returns. */
export interface ICommandBus {
  /**
   * Dispatches `command` to its handler with `context` as the execution context of the handled
   * message. When `context` is omitted the bus derives it: the ambient handled message's
   * correlation, user and tenant with `causationId` = that message's id, or a fresh context
   * (fresh `correlationId`, the rest null) when no message is being handled.
   */
  dispatch<TCommand extends Command<unknown>>(
    command: TCommand,
    context?: IExecutionContext,
  ): Promise<CommandResult<TCommand>>;
}
