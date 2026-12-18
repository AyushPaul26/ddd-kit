import { DomainException } from '../domain.exception.js';

export class InvalidVectorException extends DomainException<typeof InvalidVectorException.CODE> {
  static readonly CODE = 'INVALID_VECTOR';

  constructor(reason: string) {
    super(InvalidVectorException.CODE, `Invalid vector: ${reason}`);
  }
}