import { describe, expect, it } from 'vitest';

import { ValueObject } from './value-object.js';

let validations = 0;

class Name extends ValueObject<string> {
  protected validate(): void {
    validations += 1;
  }

  toPrimitives(): string {
    return this._value;
  }
}

class Label extends ValueObject<string> {
  protected validate(): void {}

  toPrimitives(): string {
    return this._value;
  }
}

// Composite primitives must be a type alias: an interface has no index signature and is not assignable to ValueObjectPrimitives.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
type PointPrimitives = { x: number; y: number };

class Point extends ValueObject<PointPrimitives> {
  protected validate(): void {}

  toPrimitives(): PointPrimitives {
    return { x: this._value.x, y: this._value.y };
  }
}

// One union of array, record and scalar primitives so equals() can be checked across shapes of the same class.
type MixedPrimitives = readonly number[] | { readonly [key: string]: number } | string;

class Mixed extends ValueObject<MixedPrimitives> {
  protected validate(): void {}

  toPrimitives(): MixedPrimitives {
    return this._value;
  }
}

describe('ValueObject with array primitives', () => {
  it('is equal when arrays have the same length and equal elements in order', () => {
    expect(new Mixed([1, 2, 3]).equals(new Mixed([1, 2, 3]))).toBe(true);
  });

  it('is not equal when arrays differ in length, order or any element', () => {
    expect(new Mixed([1, 2, 3]).equals(new Mixed([1, 2]))).toBe(false);
    expect(new Mixed([1, 2, 3]).equals(new Mixed([1, 3, 2]))).toBe(false);
    expect(new Mixed([1, 2, 3]).equals(new Mixed([1, 2, 4]))).toBe(false);
  });

  it('compares NaN elements equal, like scalars', () => {
    expect(new Mixed([NaN]).equals(new Mixed([NaN]))).toBe(true);
  });

  it('is not equal to a record primitive, even with matching numeric keys', () => {
    expect(new Mixed([1, 2, 3]).equals(new Mixed({ 0: 1, 1: 2, 2: 3 }))).toBe(false);
  });

  it('is not equal between an empty array and an empty record', () => {
    expect(new Mixed([]).equals(new Mixed({}))).toBe(false);
  });

  it('is not equal to a scalar primitive', () => {
    expect(new Mixed([1, 2, 3]).equals(new Mixed('scalar'))).toBe(false);
  });
});

describe('ValueObject with composite primitives', () => {
  it('is equal when every field of the primitives is equal', () => {
    expect(new Point({ x: 1, y: 2 }).equals(new Point({ x: 1, y: 2 }))).toBe(true);
  });

  it('is not equal when any field differs', () => {
    expect(new Point({ x: 1, y: 2 }).equals(new Point({ x: 1, y: 3 }))).toBe(false);
  });

  it('is not equal to a scalar value object', () => {
    expect(new Point({ x: 1, y: 2 }).equals(new Name('a'))).toBe(false);
  });
});

describe('ValueObject', () => {
  it('runs validate() on construction', () => {
    validations = 0;
    new Name('a');
    expect(validations).toBe(1);
  });

  it('is equal to another value object of the same class with equal primitives', () => {
    expect(new Name('a').equals(new Name('a'))).toBe(true);
  });

  it('is not equal when the primitives differ', () => {
    expect(new Name('a').equals(new Name('b'))).toBe(false);
  });

  it('is not equal to a value object of another class with the same primitives', () => {
    expect(new Name('a').equals(new Label('a'))).toBe(false);
  });

  it('is not equal to null or undefined', () => {
    expect(new Name('a').equals(null)).toBe(false);
    expect(new Name('a').equals(undefined)).toBe(false);
  });
});
