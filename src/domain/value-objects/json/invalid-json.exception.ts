import { DomainException } from '../domain.exception.js';

export class InvalidJsonException extends DomainException<typeof InvalidJsonException.CODE> {
  static readonly CODE = 'INVALID_JSON';

  constructor(reason: string) {
    super(InvalidJsonException.CODE, `Invalid JSON: ${reason}`);
  }
}