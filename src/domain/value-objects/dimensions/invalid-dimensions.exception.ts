import { DomainException } from '../domain.exception.js';

export class InvalidDimensionsException extends DomainException<typeof InvalidDimensionsException.CODE> {
  static readonly CODE = 'INVALID_DIMENSIONS';

  constructor(reason: string) {
    super(InvalidDimensionsException.CODE, `Invalid dimensions: ${reason}`);
  }
}