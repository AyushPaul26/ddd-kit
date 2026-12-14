import { DomainException } from '../domain.exception.js';

export class InvalidTimezoneException extends DomainException<typeof InvalidTimezoneException.CODE> {
  static readonly CODE = 'INVALID_TIMEZONE';

  constructor(reason: string) {
    super(InvalidTimezoneException.CODE, `Invalid timezone: ${reason}`);
  }
}