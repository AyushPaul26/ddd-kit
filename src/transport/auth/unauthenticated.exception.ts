import {
  ApplicationException,
  type IApplicationExceptionOptions,
} from '../../application/exceptions/application.exception.js';

/**
 * The request carries no valid token: it is missing, malformed, invalid or expired. Answers 401 by default.
 * The message is always the same, so the client never learns why the token was rejected; pass the
 * original error as `cause` to keep it for the logs.
 */
export class UnauthenticatedException extends ApplicationException<typeof UnauthenticatedException.CODE> {
  static readonly CODE = 'UNAUTHENTICATED';

  constructor(options: IApplicationExceptionOptions = {}) {
    super(UnauthenticatedException.CODE, 'A valid token is required', options);
  }
}
