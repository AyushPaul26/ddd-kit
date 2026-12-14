import type { Command, CommandResult } from '../../application/commands/command.js';
import type { ICommandBus } from '../../application/commands/command-bus.js';
import type { ICommandHandler } from '../../application/commands/command-handler.js';
import { HandlerAlreadyRegisteredException } from './handler-already-registered.exception.js';
import { HandlerNotFoundException } from './handler-not-found.exception.js';
import type { MessageType } from './message-type.js';

/** Command bus for one process. Routes by the exact class of the command. */
export class InMemoryCommandBus implements ICommandBus {
  private readonly handlers = new Map<MessageType<Command<unknown>>, ICommandHandler<Command<unknown>>>();

  /** Throws `HandlerAlreadyRegisteredException` when the command class already has a handler. */
  register<TCommand extends Command<unknown>>(type: MessageType<TCommand>, handler: ICommandHandler<TCommand>): void {
    if (this.handlers.has(type)) throw new HandlerAlreadyRegisteredException(type.name);
    this.handlers.set(type, handler as ICommandHandler<Command<unknown>>);
  }

  /** Rejects with `HandlerNotFoundException` when no handler is registered for the command's class. */
  async dispatch<TCommand extends Command<unknown>>(command: TCommand): Promise<CommandResult<TCommand>> {
    const type = command.constructor as MessageType<TCommand>;
    const handler = this.handlers.get(type);
    if (handler === undefined) throw new HandlerNotFoundException(type.name);
    return (await handler.execute(command)) as CommandResult<TCommand>;
  }
}
