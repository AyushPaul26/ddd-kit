import { ValueObject } from '../value-object.js';
import { InvalidPhoneException } from './invalid-phone.exception.js';

/** Phone number: normalized to E.164-style storage before validation, with nestjs-kit's rules. */
export class PhoneValueObject extends ValueObject<string> {
  private static readonly PHONE_PATTERN = /^\+[1-9]\d{1,14}$/;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the format error instead of a TypeError.
    super(PhoneValueObject.normalize(value ?? ''));
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!PhoneValueObject.PHONE_PATTERN.test(this._value))
      throw new InvalidPhoneException('Invalid phone number format');
    // Length 8 means '+' plus the 7 minimum digits; the pattern already rejects more than 15 digits.
    if (this._value.length < 8) throw new InvalidPhoneException('Phone number must be between 7 and 15 digits');
  }

  private static normalize(value: string): string {
    const digits = value.replace(/[^\d+]/g, '');
    return digits.startsWith('+') ? digits : `+${digits}`;
  }

  toPrimitives(): string {
    return this._value;
  }
}