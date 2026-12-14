import { DomainException } from '../domain.exception.js';

export class InvalidPhoneCodeException extends DomainException<typeof InvalidPhoneCodeException.CODE> {
  static readonly CODE = 'INVALID_PHONE_CODE';

  constructor(reason: string) {
    super(InvalidPhoneCodeException.CODE, `Invalid phone code: ${reason}`);
  }
}