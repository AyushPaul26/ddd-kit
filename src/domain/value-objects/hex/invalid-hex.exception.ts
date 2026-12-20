import { DomainException } from '../domain.exception.js';

/** Ported from nestjs-kit: failure of the hex value object. */
export class InvalidHexException extends DomainException<typeof InvalidHexException.CODE> {
  static readonly CODE = 'INVALID_HEX';

  constructor(reason: string) {
    super(InvalidHexException.CODE, `Invalid hex: ${reason}`);
  }
}