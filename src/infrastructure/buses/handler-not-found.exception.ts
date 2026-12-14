import { ApplicationException } from '../../application/exceptions/application.exception.js';

/** A command or query was dispatched with no handler registered for its class. A wiring mistake. */
export class HandlerNotFoundException extends ApplicationException<typeof HandlerNotFoundException.CODE> {
  static readonly CODE = 'HANDLER_NOT_FOUND';

  constructor(messageName: string) {
    super(HandlerNotFoundException.CODE, `No handler registered for ${messageName}`);
  }
}
