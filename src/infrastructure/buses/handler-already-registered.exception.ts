import { ApplicationException } from '../../application/exceptions/application.exception.js';

/** A second handler was registered for a command or query class. Each one has exactly one handler. */
export class HandlerAlreadyRegisteredException extends ApplicationException<
  typeof HandlerAlreadyRegisteredException.CODE
> {
  static readonly CODE = 'HANDLER_ALREADY_REGISTERED';

  constructor(messageName: string) {
    super(HandlerAlreadyRegisteredException.CODE, `A handler is already registered for ${messageName}`);
  }
}
