import { DomainException } from '../domain.exception.js';

export class InvalidColorException extends DomainException<typeof InvalidColorException.CODE> {
  static readonly CODE = 'INVALID_COLOR';

  constructor(reason: string) {
    super(InvalidColorException.CODE, `Invalid color: ${reason}`);
  }
}