import { ValueObject } from '../value-object.js';
import { InvalidLocaleException } from './invalid-locale.exception.js';

/** Locale tag: trimmed and lowercased before validation, with nestjs-kit's rules. */
export class LocaleValueObject extends ValueObject<string> {
  // The reference pattern also allowed an uppercase country part (-[A-Z]{2}), unreachable after lowercasing.
  private static readonly LOCALE_PATTERN = /^[a-z]{2}$/;
  private static readonly MIN_LENGTH = 2;
  private static readonly MAX_LENGTH = 10;

  // Common locale identifiers for validation, verbatim from the reference; the compound entries are
  // unreachable for the same reason as the dropped pattern branch.
  private static readonly COMMON_LOCALES = new Set([
    'en',
    'en-US',
    'en-GB',
    'en-CA',
    'en-AU',
    'es',
    'es-ES',
    'es-MX',
    'es-AR',
    'es-CO',
    'es-CL',
    'es-PE',
    'es-VE',
    'fr',
    'fr-FR',
    'fr-CA',
    'fr-BE',
    'fr-CH',
    'de',
    'de-DE',
    'de-AT',
    'de-CH',
    'it',
    'it-IT',
    'it-CH',
    'pt',
    'pt-BR',
    'pt-PT',
    'nl',
    'nl-NL',
    'nl-BE',
    'ru',
    'ru-RU',
    'ja',
    'ja-JP',
    'ko',
    'ko-KR',
    'zh',
    'zh-CN',
    'zh-TW',
    'ar',
    'ar-SA',
    'ar-EG',
    'ar-AE',
    'hi',
    'hi-IN',
    'th',
    'th-TH',
    'vi',
    'vi-VN',
    'tr',
    'tr-TR',
    'pl',
    'pl-PL',
    'cs',
    'cs-CZ',
    'sk',
    'sk-SK',
    'hu',
    'hu-HU',
    'ro',
    'ro-RO',
    'bg',
    'bg-BG',
    'hr',
    'hr-HR',
    'sr',
    'sr-RS',
    'sl',
    'sl-SI',
    'et',
    'et-EE',
    'lv',
    'lv-LV',
    'lt',
    'lt-LT',
    'fi',
    'fi-FI',
    'sv',
    'sv-SE',
    'no',
    'no-NO',
    'da',
    'da-DK',
    'is',
    'is-IS',
    'el',
    'el-GR',
    'he',
    'he-IL',
    'uk',
    'uk-UA',
    'be',
    'be-BY',
    'ka',
    'ka-GE',
    'hy',
    'hy-AM',
    'az',
    'az-AZ',
    'kk',
    'kk-KZ',
    'ky',
    'ky-KG',
    'uz',
    'uz-UZ',
    'mn',
    'mn-MN',
  ]);

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the length error instead of a TypeError.
    super((value ?? '').trim().toLowerCase());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (this._value.length < LocaleValueObject.MIN_LENGTH) throw new InvalidLocaleException(`length must be at least ${LocaleValueObject.MIN_LENGTH}`);
    if (this._value.length > LocaleValueObject.MAX_LENGTH) throw new InvalidLocaleException(`length must be at most ${LocaleValueObject.MAX_LENGTH}`);
    if (!LocaleValueObject.LOCALE_PATTERN.test(this._value)) throw new InvalidLocaleException(`value does not match ${LocaleValueObject.LOCALE_PATTERN}`);
    if (!LocaleValueObject.COMMON_LOCALES.has(this._value)) throw new InvalidLocaleException(`Locale ${this._value} is not recognized as a valid locale`);
  }

  toPrimitives(): string {
    return this._value;
  }
}