import { describe, expect, it } from 'vitest';

import { TimezoneValueObject } from './timezone.value-object.js';
import { InvalidTimezoneException } from './invalid-timezone.exception.js';

describe('TimezoneValueObject', () => {
  it('accepts a valid timezone', () => {
    const vo = new TimezoneValueObject('Europe/Madrid');

    expect(vo.value).toBe('Europe/Madrid');
    expect(vo.toPrimitives()).toBe('Europe/Madrid');
  });

  it.each([
    ['a zone without a region', 'UTC'],
    ['the reference valid timezones', 'Europe/London'],
    ['the reference valid timezones', 'America/New_York'],
    ['the reference valid timezones', 'Asia/Tokyo'],
    ['the reference valid timezones', 'Pacific/Auckland'],
    ['a zone outside the reference list', 'Europe/Lisbon'],
    ['a zone outside the reference list', 'Africa/Cairo'],
    ['a zone with three segments', 'America/Argentina/Buenos_Aires'],
    ['a zone with lowercase words', 'America/Port-au-Prince'],
    ['an alias, kept as written', 'Etc/UTC'],
    ['an alias, kept as written', 'Asia/Kolkata'],
    ['a two-letter alias', 'NZ'],
    ['an Etc zone with an offset in its name', 'Etc/GMT+5'],
  ])('accepts %s', (_label, value) => {
    expect(new TimezoneValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a value shorter than the minimum length', 'a'],
    ['an unknown timezone', 'Invalid/Timezone'],
    ['a lowercase timezone', 'europe/madrid'],
    ['a lowercase alias', 'asia/kolkata'],
    ['an uppercase timezone', 'EUROPE/MADRID'],
    ['a UTC offset, which is not a zone', '+01:00'],
    ['a timezone longer than 50 characters', 'a'.repeat(51)],
  ])('rejects %s', (_label, value) => {
    expect(() => new TimezoneValueObject(value)).toThrow(InvalidTimezoneException);
  });

  it('throws an exception with a code', () => {
    expect(() => new TimezoneValueObject('Invalid/Timezone')).toThrow(expect.objectContaining({ code: InvalidTimezoneException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new TimezoneValueObject('')).toThrow('Invalid timezone: length must be at least 2');
    expect(() => new TimezoneValueObject('a')).toThrow('Invalid timezone: length must be at least 2');
    expect(() => new TimezoneValueObject('Invalid/Timezone')).toThrow('Invalid timezone: Timezone Invalid/Timezone is not recognized as a valid timezone');
    expect(() => new TimezoneValueObject('a'.repeat(51))).toThrow('Invalid timezone: length must be at most 50');
  });

  it('trims the value before validating', () => {
    expect(new TimezoneValueObject('  Europe/Madrid  ').value).toBe('Europe/Madrid');
  });

  it('is equal to another instance with the same timezone', () => {
    const a = new TimezoneValueObject('Europe/Madrid');

    expect(a.equals(new TimezoneValueObject('Europe/Madrid'))).toBe(true);
    expect(a.equals(new TimezoneValueObject('America/New_York'))).toBe(false);
  });
});