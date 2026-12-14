import { DomainException } from '../domain.exception.js';

export class InvalidPhoneException extends DomainException<typeof InvalidPhoneException.CODE> {
  static readonly CODE = 'INVALID_PHONE';

  constructor(reason: string) {
    super(InvalidPhoneException.CODE, `Invalid phone: ${reason}`);
  }
}