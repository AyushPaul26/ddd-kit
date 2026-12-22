import { describe, expect, it } from 'vitest';

import { InvalidEnumException } from '../enum/invalid-enum.exception.js';
import { InvalidLengthUnitException } from './invalid-length-unit.exception.js';
import { LENGTH_UNITS } from './length-units.constants.js';
import { LengthUnitValueObject } from './length-unit.value-object.js';

describe('LengthUnitValueObject', () => {
  it('exposes the five length units of nestjs-kit', () => {
    expect([...LENGTH_UNITS]).toEqual(['MILLIMETER', 'CENTIMETER', 'METER', 'INCH', 'FOOT']);
  });

  it.each([...LENGTH_UNITS])('accepts %s', (unit) => {
    const vo = new LengthUnitValueObject(unit);

    expect(vo.value).toBe(unit);
    expect(vo.toPrimitives()).toBe(unit);
  });

  it.each([
    ['an empty string', ''],
    ['a lowercase unit', 'meter'],
    ['an unknown unit', 'FURLONG'],
    ['a number-like string', '1'],
  ])('rejects %s', (_label, value) => {
    expect(() => new LengthUnitValueObject(value)).toThrow(InvalidLengthUnitException);
    expect(() => new LengthUnitValueObject(value)).toThrow(
      expect.objectContaining({ code: InvalidLengthUnitException.CODE }),
    );
  });

  it('throws its own exception, not the enum base one', () => {
    let caught: unknown;
    try {
      new LengthUnitValueObject('FURLONG');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(InvalidLengthUnitException);
    expect(caught).not.toBeInstanceOf(InvalidEnumException);
  });

  it('reports the failure reason in the message', () => {
    expect(() => new LengthUnitValueObject('FURLONG')).toThrow(
      'Invalid length unit: value must be one of: MILLIMETER, CENTIMETER, METER, INCH, FOOT',
    );
  });

  it('is equal to another instance with the same unit', () => {
    const a = new LengthUnitValueObject('METER');

    expect(a.equals(new LengthUnitValueObject('METER'))).toBe(true);
    expect(a.equals(new LengthUnitValueObject('FOOT'))).toBe(false);
  });
});