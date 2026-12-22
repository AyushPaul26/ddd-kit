import { describe, expect, it } from 'vitest';

import { LocaleValueObject } from './locale.value-object.js';
import { InvalidLocaleException } from './invalid-locale.exception.js';

describe('LocaleValueObject', () => {
  it('accepts a valid locale', () => {
    const vo = new LocaleValueObject('en');

    expect(vo.value).toBe('en');
    expect(vo.toPrimitives()).toBe('en');
  });

  it.each([
    ['a language-only locale', 'en'],
    ['the reference valid locales', 'es'],
    ['the reference valid locales', 'fr'],
    ['the reference valid locales', 'de'],
    ['another common locale', 'ja'],
    ['a language outside the reference list', 'ca'],
    ['a language outside the reference list', 'eu'],
    ['a language with a region', 'en-US'],
    ['a language with a region', 'es-ES'],
    ['a language with a numeric region', 'es-419'],
  ])('accepts %s', (_label, value) => {
    expect(new LocaleValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a single character', 'e'],
    ['an unknown language', 'xx'],
    ['an invalid locale format', 'invalid-locale-format'],
    ['an unknown region', 'en-XX'],
    ['an underscore separator', 'en_US'],
    ['an incomplete region', 'en-'],
    ['a locale longer than 10 characters', 'abcdefghijk'],
  ])('rejects %s', (_label, value) => {
    expect(() => new LocaleValueObject(value)).toThrow(InvalidLocaleException);
  });

  it('throws an exception with a code', () => {
    expect(() => new LocaleValueObject('xx')).toThrow(expect.objectContaining({ code: InvalidLocaleException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new LocaleValueObject('')).toThrow('Invalid locale: length must be at least 2');
    expect(() => new LocaleValueObject('xx')).toThrow('Invalid locale: Locale xx is not recognized as a valid locale');
    expect(() => new LocaleValueObject('en-XX')).toThrow('Invalid locale: Locale en-XX is not recognized as a valid locale');
    expect(() => new LocaleValueObject('en_US')).toThrow('Invalid locale: value does not match');
    expect(() => new LocaleValueObject('abcdefghijk')).toThrow('Invalid locale: length must be at most 10');
  });

  it.each([
    ['  EN  ', 'en'],
    ['en-us', 'en-US'],
    ['EN-US', 'en-US'],
  ])('normalizes %j to %s before validating', (value, expected) => {
    expect(new LocaleValueObject(value).value).toBe(expected);
  });

  it('rejects nullish values, coerced to an empty string', () => {
    expect(() => new LocaleValueObject(null as unknown as string)).toThrow(InvalidLocaleException);
    expect(() => new LocaleValueObject(undefined as unknown as string)).toThrow(InvalidLocaleException);
  });

  it('is equal to another instance with the same locale', () => {
    const a = new LocaleValueObject('en');

    expect(a.equals(new LocaleValueObject('en'))).toBe(true);
    expect(a.equals(new LocaleValueObject('es'))).toBe(false);
    expect(new LocaleValueObject('en-us').equals(new LocaleValueObject('en-US'))).toBe(true);
  });
});