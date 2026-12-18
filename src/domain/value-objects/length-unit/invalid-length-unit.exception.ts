import { DomainException } from '../domain.exception.js';

export class InvalidLengthUnitException extends DomainException<typeof InvalidLengthUnitException.CODE> {
  static readonly CODE = 'INVALID_LENGTH_UNIT';

  constructor(reason: string) {
    super(InvalidLengthUnitException.CODE, `Invalid length unit: ${reason}`);
  }
}