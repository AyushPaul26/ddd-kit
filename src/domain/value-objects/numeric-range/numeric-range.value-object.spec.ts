import { describe, expect, it } from 'vitest';

import { InvalidNumericRangeException } from './invalid-numeric-range.exception.js';
import { NumericRangeValueObject } from './numeric-range.value-object.js';

describe('NumericRangeValueObject', () => {
  it('builds from min and max and exposes them', () => {
    const range = new NumericRangeValueObject({ min: 1, max: 5 });

    expect(range.min).toBe(1);
    expect(range.max).toBe(5);
    expect(range.value).toEqual({ min: 1, max: 5 });
    expect(range.toPrimitives()).toEqual({ min: 1, max: 5 });
  });

  it('accepts min equal to max', () => {
    const range = new NumericRangeValueObject({ min: 3, max: 3 });

    expect(range.value).toEqual({ min: 3, max: 3 });
    expect(range.toPrimitives()).toEqual({ min: 3, max: 3 });
  });

  it('rejects min greater than max', () => {
    expect(() => new NumericRangeValueObject({ min: 5, max: 1 })).toThrow(InvalidNumericRangeException);
    expect(() => new NumericRangeValueObject({ min: 5, max: 1 })).toThrow(
      expect.objectContaining({ code: InvalidNumericRangeException.CODE }),
    );
  });

  it.each([
    ['a NaN min', { min: NaN, max: 5 }],
    ['a NaN max', { min: 1, max: NaN }],
    ['an infinite min', { min: -Infinity, max: 5 }],
    ['an infinite max', { min: 1, max: Infinity }],
  ])('rejects %s', (_label, bounds) => {
    expect(() => new NumericRangeValueObject(bounds)).toThrow(InvalidNumericRangeException);
    expect(() => new NumericRangeValueObject(bounds)).toThrow(
      expect.objectContaining({ code: InvalidNumericRangeException.CODE }),
    );
  });

  it('reports the failure reason in the message', () => {
    expect(() => new NumericRangeValueObject({ min: 5, max: 1 })).toThrow(
      'Invalid numeric range: min cannot be greater than max',
    );
    expect(() => new NumericRangeValueObject({ min: NaN, max: 1 })).toThrow(
      'Invalid numeric range: min and max must be finite numbers',
    );
  });

  it('is equal to another instance with the same bounds', () => {
    const range = new NumericRangeValueObject({ min: 1, max: 5 });

    expect(range.equals(new NumericRangeValueObject({ min: 1, max: 5 }))).toBe(true);
    expect(range.equals(new NumericRangeValueObject({ min: 2, max: 5 }))).toBe(false);
    expect(range.equals(new NumericRangeValueObject({ min: 1, max: 6 }))).toBe(false);
  });
});