import { DomainException } from '../domain.exception.js';

export class InvalidMimeTypeException extends DomainException<typeof InvalidMimeTypeException.CODE> {
  static readonly CODE = 'INVALID_MIME_TYPE';

  constructor(reason: string) {
    super(InvalidMimeTypeException.CODE, `Invalid MIME type: ${reason}`);
  }
}