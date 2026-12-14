import type { Command, CommandResult } from './command.js';

/** Port that hands a command to its only handler and returns what the handler returns. */
export interface ICommandBus {
  dispatch<TCommand extends Command<unknown>>(command: TCommand): Promise<CommandResult<TCommand>>;
}
