import { ValueObject } from '../value-object.js';
import { InvalidHexException } from './invalid-hex.exception.js';

/** Hexadecimal string: lowercased before validation, with nestjs-kit's rules (no Buffer, per S3). */
export class HexValueObject extends ValueObject<string> {
  private static readonly HEX_PATTERN = /^[0-9a-fA-F]+$/;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-hex error instead of a TypeError.
    super((value ?? '').toLowerCase());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value || this._value.trim() === '') {
      throw new InvalidHexException('Hex value cannot be empty');
    }

    if (!HexValueObject.HEX_PATTERN.test(this._value)) {
      throw new InvalidHexException('Value must be a valid hexadecimal string');
    }
  }

  /** The hex value parsed as a base-16 number. */
  toNumber(): number {
    return parseInt(this._value, 16);
  }

  toPrimitives(): string {
    return this._value;
  }
}