import { describe, expect, it } from 'vitest';

import { InvalidPhoneException } from './invalid-phone.exception.js';
import { PhoneValueObject } from './phone.value-object.js';

describe('PhoneValueObject', () => {
  it('accepts a phone number in international format', () => {
    const vo = new PhoneValueObject('+1234567890');

    expect(vo.value).toBe('+1234567890');
    expect(vo.toPrimitives()).toBe('+1234567890');
  });

  it.each([
    ['a national number, normalized with a leading +', '1234567890', '+1234567890'],
    ['a formatted number, reduced to digits', '+34 612 345 678', '+34612345678'],
    ['the shortest valid number, 7 digits', '+1234567', '+1234567'],
    ['the longest valid number, 15 digits', '+123456789012345', '+123456789012345'],
  ])('accepts %s', (_label, value, expected) => {
    expect(new PhoneValueObject(value).value).toBe(expected);
  });

  it.each([
    ['an empty string', ''],
    ['a value with no digits', 'abc'],
    ['a number with only 3 digits', '123'],
    ['a number with 6 digits', '123456'],
    ['a number with more than 15 digits', '+12345678901234567'],
    ['a number whose first digit is 0, outside the reference pattern', '+0123456789'],
  ])('rejects %s', (_label, value) => {
    expect(() => new PhoneValueObject(value)).toThrow(InvalidPhoneException);
  });

  it('rejects nullish values, coerced to an empty string', () => {
    expect(() => new PhoneValueObject(null as unknown as string)).toThrow(InvalidPhoneException);
    expect(() => new PhoneValueObject(undefined as unknown as string)).toThrow(InvalidPhoneException);
  });

  it('throws an exception with a code', () => {
    expect(() => new PhoneValueObject('abc')).toThrow(
      expect.objectContaining({ code: InvalidPhoneException.CODE }),
    );
  });

  it('reports the failure reason in the message', () => {
    expect(() => new PhoneValueObject('')).toThrow('Invalid phone: Invalid phone number format');
    expect(() => new PhoneValueObject('123456')).toThrow(
      'Invalid phone: Phone number must be between 7 and 15 digits',
    );
  });

  it('is equal to another instance with the same phone number', () => {
    const a = new PhoneValueObject('+1234567890');

    expect(a.equals(new PhoneValueObject('1234567890'))).toBe(true);
    expect(a.equals(new PhoneValueObject('+1987654321'))).toBe(false);
  });
});