import { describe, expect, it } from 'vitest';

import { InvalidLengthUnitException } from '../length-unit/invalid-length-unit.exception.js';
import { DimensionsValueObject, type IDimensionsInput } from './dimensions.value-object.js';
import { InvalidDimensionsException } from './invalid-dimensions.exception.js';

describe('DimensionsValueObject', () => {
  it('builds from length, width, height and unit and exposes them', () => {
    const dimensions = new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' });

    expect(dimensions.length).toBe(2);
    expect(dimensions.width).toBe(3);
    expect(dimensions.height).toBe(4);
    expect(dimensions.unit).toBe('CENTIMETER');
    expect(dimensions.value).toEqual({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' });
    expect(dimensions.toPrimitives()).toEqual({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' });
  });

  it('computes volume, areas and extreme dimensions', () => {
    const dimensions = new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' });

    expect(dimensions.getVolume()).toBe(24);
    expect(dimensions.getBaseArea()).toBe(6);
    expect(dimensions.getSurfaceArea()).toBe(52);
    expect(dimensions.getLateralSurfaceArea()).toBe(40);
    expect(dimensions.getLongestDimension()).toBe(4);
    expect(dimensions.getShortestDimension()).toBe(2);
    expect(dimensions.isCube()).toBe(false);
  });

  it('recognises a cube', () => {
    expect(new DimensionsValueObject({ length: 2, width: 2, height: 2, unit: 'METER' }).isCube()).toBe(true);
  });

  it.each([
    ['a zero length', { length: 0, width: 3, height: 4, unit: 'CENTIMETER' }],
    ['a negative width', { length: 2, width: -1, height: 4, unit: 'CENTIMETER' }],
    ['a NaN height', { length: 2, width: 3, height: Number.NaN, unit: 'CENTIMETER' }],
    ['an infinite length', { length: Number.POSITIVE_INFINITY, width: 3, height: 4, unit: 'CENTIMETER' }],
    ['a string length', { length: '2' as unknown as number, width: 3, height: 4, unit: 'CENTIMETER' }],
    ['a missing length', { width: 3, height: 4, unit: 'CENTIMETER' } as IDimensionsInput],
    ['a missing width', { length: 2, height: 4, unit: 'CENTIMETER' } as IDimensionsInput],
    ['a missing height', { length: 2, width: 3, unit: 'CENTIMETER' } as IDimensionsInput],
  ])('rejects %s', (_label, dimensions) => {
    expect(() => new DimensionsValueObject(dimensions)).toThrow(InvalidDimensionsException);
    expect(() => new DimensionsValueObject(dimensions)).toThrow(
      expect.objectContaining({ code: InvalidDimensionsException.CODE }),
    );
  });

  it.each([
    ['a length below min', { length: 0.5, width: 3, height: 4, unit: 'CENTIMETER' }, { min: 1 }],
    ['a height above max', { length: 2, width: 3, height: 11, unit: 'CENTIMETER' }, { max: 10 }],
  ])('rejects %s', (_label, dimensions, options) => {
    expect(() => new DimensionsValueObject(dimensions, options)).toThrow(InvalidDimensionsException);
    expect(() => new DimensionsValueObject(dimensions, options)).toThrow(
      expect.objectContaining({ code: InvalidDimensionsException.CODE }),
    );
  });

  it('accepts values at the min and max bounds', () => {
    const dimensions = new DimensionsValueObject(
      { length: 1, width: 5, height: 10, unit: 'METER' },
      { min: 1, max: 10 },
    );

    expect(dimensions.length).toBe(1);
    expect(dimensions.height).toBe(10);
  });

  it.each([
    [
      'a decimal when decimals are not allowed',
      { length: 2.5, width: 3, height: 4, unit: 'CENTIMETER' },
      { allowDecimals: false },
    ],
    [
      'more decimal places than the precision',
      { length: 2, width: 3, height: 4.555, unit: 'CENTIMETER' },
      { precision: 2 },
    ],
  ])('rejects %s', (_label, dimensions, options) => {
    expect(() => new DimensionsValueObject(dimensions, options)).toThrow(InvalidDimensionsException);
    expect(() => new DimensionsValueObject(dimensions, options)).toThrow(
      expect.objectContaining({ code: InvalidDimensionsException.CODE }),
    );
  });

  it('accepts decimals within the precision', () => {
    const dimensions = new DimensionsValueObject(
      { length: 2.5, width: 3.25, height: 4, unit: 'CENTIMETER' },
      { precision: 2 },
    );

    expect(dimensions.length).toBe(2.5);
    expect(dimensions.width).toBe(3.25);
  });

  it.each([
    ['an unknown unit', 'FURLONG'],
    ['a lowercase unit', 'meter'],
    ['an empty unit', ''],
  ])('rejects %s', (_label, unit) => {
    expect(() => new DimensionsValueObject({ length: 2, width: 3, height: 4, unit })).toThrow(
      InvalidDimensionsException,
    );
    expect(() => new DimensionsValueObject({ length: 2, width: 3, height: 4, unit })).toThrow(
      expect.objectContaining({ code: InvalidDimensionsException.CODE }),
    );
  });

  it('does not leak the length unit exception for an unknown unit', () => {
    let caught: unknown;
    try {
      new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'FURLONG' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(InvalidDimensionsException);
    expect(caught).not.toBeInstanceOf(InvalidLengthUnitException);
  });

  it('reports the failure reason in the message', () => {
    expect(() => new DimensionsValueObject({ length: 0, width: 3, height: 4, unit: 'CENTIMETER' })).toThrow(
      'Invalid dimensions: length must be greater than 0',
    );
    expect(() => new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'FURLONG' })).toThrow(
      'Invalid dimensions: unit must be one of: MILLIMETER, CENTIMETER, METER, INCH, FOOT',
    );
    expect(() =>
      new DimensionsValueObject({ length: 0.5, width: 3, height: 4, unit: 'CENTIMETER' }, { min: 1 }),
    ).toThrow('Invalid dimensions: length must be at least 1');
    expect(() => new DimensionsValueObject({ length: 2, height: 4, unit: 'CENTIMETER' } as IDimensionsInput)).toThrow(
      'Invalid dimensions: Width is required',
    );
  });

  it('is equal to another instance with the same dimensions and unit', () => {
    const dimensions = new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' });

    expect(
      dimensions.equals(new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'CENTIMETER' })),
    ).toBe(true);
    expect(dimensions.equals(new DimensionsValueObject({ length: 2, width: 3, height: 5, unit: 'CENTIMETER' }))).toBe(
      false,
    );
    expect(dimensions.equals(new DimensionsValueObject({ length: 2, width: 3, height: 4, unit: 'METER' }))).toBe(
      false,
    );
  });
});