import { DomainException } from '../domain.exception.js';

export class InvalidNumericRangeException extends DomainException<typeof InvalidNumericRangeException.CODE> {
  static readonly CODE = 'INVALID_NUMERIC_RANGE';

  constructor(reason: string) {
    super(InvalidNumericRangeException.CODE, `Invalid numeric range: ${reason}`);
  }
}