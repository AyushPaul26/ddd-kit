import { DomainException } from '../domain.exception.js';

export class InvalidEmailException extends DomainException<typeof InvalidEmailException.CODE> {
  static readonly CODE = 'INVALID_EMAIL';

  constructor(reason: string) {
    super(InvalidEmailException.CODE, `Invalid email: ${reason}`);
  }
}