import { describe, expect, it } from 'vitest';

import { InvalidHexException } from './invalid-hex.exception.js';
import { HexValueObject } from './hex.value-object.js';

describe('HexValueObject', () => {
  it('accepts a valid hexadecimal value, lowercased', () => {
    const vo = new HexValueObject('FF');

    expect(vo.value).toBe('ff');
    expect(vo.toPrimitives()).toBe('ff');
  });

  it('converts to a number', () => {
    expect(new HexValueObject('ff').toNumber()).toBe(255);
    expect(new HexValueObject('1a').toNumber()).toBe(26);
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['a non-hexadecimal string', 'xyz'],
    ['a string with invalid characters', '12g'],
  ])('rejects %s', (_label, value) => {
    expect(() => new HexValueObject(value)).toThrow(InvalidHexException);
  });

  it('throws an exception with a code', () => {
    expect(() => new HexValueObject('xyz')).toThrow(
      expect.objectContaining({ code: InvalidHexException.CODE }),
    );
  });

  it('is equal to another instance with equal primitives', () => {
    expect(new HexValueObject('ff').equals(new HexValueObject('FF'))).toBe(true);
    expect(new HexValueObject('ff').equals(new HexValueObject('1a'))).toBe(false);
    expect(new HexValueObject('ff').equals(null)).toBe(false);
    expect(new HexValueObject('ff').equals(undefined)).toBe(false);
  });
});