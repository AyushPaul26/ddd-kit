import { ValueObject } from '../value-object.js';
import { InvalidEmailException } from './invalid-email.exception.js';

/** Email address: lowercased and trimmed before validation, with nestjs-kit's rules. */
export class EmailValueObject extends ValueObject<string> {
  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-email error instead of a TypeError.
    super((value ?? '').toLowerCase().trim());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidEmailException('Email cannot be empty');

    // Practical RFC 5322-oriented pattern, ported from nestjs-kit.
    const emailPattern =
      /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    if (!emailPattern.test(this._value)) throw new InvalidEmailException('Invalid email format');
    if (this._value.length > 254) throw new InvalidEmailException('Email is too long (max 254 characters)');

    const localPart = this._value.split('@')[0] ?? '';
    if (localPart.length > 64) throw new InvalidEmailException('Local part of email is too long (max 64 characters)');
  }

  toPrimitives(): string {
    return this._value;
  }
}