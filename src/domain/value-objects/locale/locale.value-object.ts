import { ValueObject } from '../value-object.js';
import { InvalidLocaleException } from './invalid-locale.exception.js';

/**
 * Locale tag: a two-letter language with an optional region (`en`, `en-US`, `es-419`). Trimmed and
 * normalized to its canonical case before validation. Languages and regions are the ones the
 * runtime's `Intl` knows.
 */
export class LocaleValueObject extends ValueObject<string> {
  private static readonly LOCALE_PATTERN = /^[a-z]{2}(?:-(?:[A-Z]{2}|\d{3}))?$/;
  private static readonly MIN_LENGTH = 2;
  private static readonly MAX_LENGTH = 10;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the length error instead of a TypeError.
    super(LocaleValueObject.normalize(value ?? ''));
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (this._value.length < LocaleValueObject.MIN_LENGTH) throw new InvalidLocaleException(`length must be at least ${LocaleValueObject.MIN_LENGTH}`);
    if (this._value.length > LocaleValueObject.MAX_LENGTH) throw new InvalidLocaleException(`length must be at most ${LocaleValueObject.MAX_LENGTH}`);
    if (!LocaleValueObject.LOCALE_PATTERN.test(this._value)) throw new InvalidLocaleException(`value does not match ${LocaleValueObject.LOCALE_PATTERN}`);
    if (!LocaleValueObject.isKnown(this._value)) throw new InvalidLocaleException(`Locale ${this._value} is not recognized as a valid locale`);
  }

  private static normalize(value: string): string {
    const [language = '', ...rest] = value.trim().split('-');
    return [language.toLowerCase(), ...rest.map((part) => part.toUpperCase())].join('-');
  }

  private static isKnown(locale: string): boolean {
    const [language = '', region] = locale.split('-');
    const isNamed = (type: 'language' | 'region', code: string): boolean =>
      new Intl.DisplayNames('en', { type, fallback: 'none' }).of(code) !== undefined;

    return isNamed('language', language) && (region === undefined || isNamed('region', region));
  }

  toPrimitives(): string {
    return this._value;
  }
}