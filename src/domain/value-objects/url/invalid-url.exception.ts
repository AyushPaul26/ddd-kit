import { DomainException } from '../domain.exception.js';

export class InvalidUrlException extends DomainException<typeof InvalidUrlException.CODE> {
  static readonly CODE = 'INVALID_URL';

  constructor(reason: string) {
    super(InvalidUrlException.CODE, `Invalid URL: ${reason}`);
  }
}