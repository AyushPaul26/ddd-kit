import { ValueObject } from '../value-object.js';
import { InvalidMimeTypeException } from './invalid-mime-type.exception.js';

/** MIME type: trimmed and lowercased before validation, with nestjs-kit's rules. */
export class MimeTypeValueObject extends ValueObject<string> {
  private static readonly MAX_LENGTH = 255;
  private static readonly MIME_TYPE_PATTERN = /^[a-zA-Z0-9][\w!#$&\-^.+]*\/[a-zA-Z0-9][\w!#$&\-^.+]*$/;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-mime-type error instead of a TypeError.
    super((value ?? '').trim().toLowerCase());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidMimeTypeException('MIME type cannot be empty');

    if (this._value.length > MimeTypeValueObject.MAX_LENGTH) {
      throw new InvalidMimeTypeException(
        `MIME type is too long (max ${MimeTypeValueObject.MAX_LENGTH} characters)`,
      );
    }

    if (!MimeTypeValueObject.MIME_TYPE_PATTERN.test(this._value)) {
      throw new InvalidMimeTypeException('MIME type must have the form "type/subtype" (e.g. "image/png")');
    }
  }

  /** The type part, before the '/'. */
  getType(): string {
    return this._value.split('/')[0] ?? '';
  }

  /** The subtype part, after the '/'. */
  getSubtype(): string {
    return this._value.split('/')[1] ?? '';
  }

  toPrimitives(): string {
    return this._value;
  }
}