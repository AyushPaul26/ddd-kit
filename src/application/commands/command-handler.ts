import type { Command, CommandResult } from './command.js';

/** Runs one command type. Each command type has exactly one handler. Fails by throwing. */
export interface ICommandHandler<TCommand extends Command<unknown>> {
  execute(command: TCommand): Promise<CommandResult<TCommand>>;
}
