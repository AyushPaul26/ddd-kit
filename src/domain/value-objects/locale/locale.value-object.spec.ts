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
  ])('accepts %s', (_label, value) => {
    expect(new LocaleValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a single character', 'e'],
    ['a locale not in the common list', 'xx'],
    ['an invalid locale format', 'invalid-locale-format'],
    ['a compound locale', 'en-US'],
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
    expect(() => new LocaleValueObject('en-us')).toThrow('Invalid locale: value does not match /^[a-z]{2}$/');
    expect(() => new LocaleValueObject('abcdefghijk')).toThrow('Invalid locale: length must be at most 10');
  });

  it('trims and lowercases the value before validating', () => {
    expect(new LocaleValueObject('  EN  ').value).toBe('en');
  });

  it('is equal to another instance with the same locale', () => {
    const a = new LocaleValueObject('en');

    expect(a.equals(new LocaleValueObject('en'))).toBe(true);
    expect(a.equals(new LocaleValueObject('es'))).toBe(false);
  });
});