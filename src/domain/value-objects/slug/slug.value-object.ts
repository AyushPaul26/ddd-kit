import { ValueObject } from '../value-object.js';
import { InvalidSlugException } from './invalid-slug.exception.js';

/** URL-friendly slug: trimmed before validation, with nestjs-kit's rules. */
export class SlugValueObject extends ValueObject<string> {
  private static readonly SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  private static readonly MAX_LENGTH = 100;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-slug error instead of a TypeError.
    super((value ?? '').trim());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value || /^-+$/.test(this._value)) throw new InvalidSlugException('Slug cannot be empty or contain only hyphens');
    if (this._value.length > SlugValueObject.MAX_LENGTH) throw new InvalidSlugException(`length must be at most ${SlugValueObject.MAX_LENGTH}`);
    if (!SlugValueObject.SLUG_PATTERN.test(this._value)) throw new InvalidSlugException('Slug must contain only lowercase letters, numbers, and hyphens');
    if (this._value.startsWith('-') || this._value.endsWith('-')) throw new InvalidSlugException('Slug cannot start or end with hyphens');
  }

  toPrimitives(): string {
    return this._value;
  }
}