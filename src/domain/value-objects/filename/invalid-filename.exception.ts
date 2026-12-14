import { DomainException } from '../domain.exception.js';

export class InvalidFilenameException extends DomainException<typeof InvalidFilenameException.CODE> {
  static readonly CODE = 'INVALID_FILENAME';

  constructor(reason: string) {
    super(InvalidFilenameException.CODE, `Invalid filename: ${reason}`);
  }
}