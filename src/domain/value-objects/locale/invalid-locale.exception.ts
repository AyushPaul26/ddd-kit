import { DomainException } from '../domain.exception.js';

export class InvalidLocaleException extends DomainException<typeof InvalidLocaleException.CODE> {
  static readonly CODE = 'INVALID_LOCALE';

  constructor(reason: string) {
    super(InvalidLocaleException.CODE, `Invalid locale: ${reason}`);
  }
}