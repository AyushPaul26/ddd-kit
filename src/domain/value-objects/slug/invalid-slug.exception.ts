import { DomainException } from '../domain.exception.js';

export class InvalidSlugException extends DomainException<typeof InvalidSlugException.CODE> {
  static readonly CODE = 'INVALID_SLUG';

  constructor(reason: string) {
    super(InvalidSlugException.CODE, `Invalid slug: ${reason}`);
  }
}