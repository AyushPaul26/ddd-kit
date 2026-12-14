import { ValueObject } from '../value-object.js';
import { InvalidFilenameException } from './invalid-filename.exception.js';

/** File name: trimmed before validation, with nestjs-kit's rules. */
export class FilenameValueObject extends ValueObject<string> {
  private static readonly MAX_LENGTH = 255;
  private static readonly FORBIDDEN_CHARS_PATTERN = /[/\\\x00-\x1f]/;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-filename error instead of a TypeError.
    super((value ?? '').trim());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidFilenameException('Filename cannot be empty');

    if (this._value.length > FilenameValueObject.MAX_LENGTH) {
      throw new InvalidFilenameException(
        `Filename is too long (max ${FilenameValueObject.MAX_LENGTH} characters)`,
      );
    }

    if (this._value === '.' || this._value === '..') {
      throw new InvalidFilenameException('Filename cannot be "." or ".."');
    }

    if (FilenameValueObject.FORBIDDEN_CHARS_PATTERN.test(this._value)) {
      throw new InvalidFilenameException('Filename cannot contain path separators or control characters');
    }
  }

  /** The file extension without the dot, lowercased; '' when the name has none. */
  getExtension(): string {
    const lastDot = this._value.lastIndexOf('.');
    if (lastDot <= 0 || lastDot === this._value.length - 1) return '';
    return this._value.slice(lastDot + 1).toLowerCase();
  }

  toPrimitives(): string {
    return this._value;
  }
}