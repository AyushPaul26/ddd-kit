import { describe, expect, it } from 'vitest';

import { InvalidColorException } from './invalid-color.exception.js';
import { ColorValueObject } from './color.value-object.js';

describe('ColorValueObject', () => {
  it.each([
    ['a 6-digit hex color', '#ff0000', '#ff0000'],
    ['a 3-digit hex color', '#F00', '#f00'],
    ['an rgb color', 'rgb(255, 0, 0)', 'rgb(255, 0, 0)'],
    ['an rgb color with mixed case and padding', '  RGB(255, 0, 0)  ', 'rgb(255, 0, 0)'],
    ['an hsl color with mixed case', 'HSL(0, 100%, 50%)', 'hsl(0, 100%, 50%)'],
    ['a named color with mixed case', 'Red', 'red'],
  ])('accepts %s', (_label, input, expected) => {
    const vo = new ColorValueObject(input);

    expect(vo.value).toBe(expected);
    expect(vo.toPrimitives()).toBe(expected);
  });

  it.each([
    ['#ff0000', 'rgb(255, 0, 0)', 'hsl(0, 100%, 50%)'],
    ['#f00', 'rgb(255, 0, 0)', 'hsl(0, 100%, 50%)'],
    ['#00ff00', 'rgb(0, 255, 0)', 'hsl(120, 100%, 50%)'],
    ['#0000ff', 'rgb(0, 0, 255)', 'hsl(240, 100%, 50%)'],
    ['#ffffff', 'rgb(255, 255, 255)', 'hsl(0, 0%, 100%)'],
    ['#000000', 'rgb(0, 0, 0)', 'hsl(0, 0%, 0%)'],
    ['rgb(0, 128, 255)', 'rgb(0, 128, 255)', 'hsl(210, 100%, 50%)'],
  ])('converts %s to rgb and hsl', (source, expectedRgb, expectedHsl) => {
    const vo = new ColorValueObject(source);

    expect(vo.toRgb()).toBe(expectedRgb);
    expect(vo.toHsl()).toBe(expectedHsl);
  });

  it.each([
    ['hsl(0, 100%, 50%)', '#ff0000'],
    ['hsl(120, 100%, 50%)', '#00ff00'],
    ['hsl(240, 100%, 50%)', '#0000ff'],
    ['hsl(0, 0%, 100%)', '#ffffff'],
    ['hsl(0, 0%, 0%)', '#000000'],
  ])('converts %s to hex', (hsl, expectedHex) => {
    expect(new ColorValueObject(hsl).toHex()).toBe(expectedHex);
  });

  it('round-trips hex → rgb → hsl', () => {
    const rgb = new ColorValueObject('#ff0000').toRgb();

    expect(rgb).toBe('rgb(255, 0, 0)');
    expect(new ColorValueObject(rgb).toHsl()).toBe('hsl(0, 100%, 50%)');
  });

  it('produces hsl output that satisfies isHsl()', () => {
    const hsl = new ColorValueObject('#ff0000').toHsl();

    expect(new ColorValueObject(hsl).isHsl()).toBe(true);
  });

  it('passes named colors through the converters unchanged', () => {
    const vo = new ColorValueObject('blue');

    expect(vo.value).toBe('blue');
    expect(vo.toHex()).toBe('blue');
    expect(vo.toRgb()).toBe('blue');
    expect(vo.toHsl()).toBe('blue');
  });

  it('exposes format predicates', () => {
    const hex = new ColorValueObject('#abc');
    const rgb = new ColorValueObject('rgb(1, 2, 3)');
    const hsl = new ColorValueObject('hsl(1, 2%, 3%)');

    expect([hex.isHex(), hex.isRgb(), hex.isHsl()]).toEqual([true, false, false]);
    expect([rgb.isHex(), rgb.isRgb(), rgb.isHsl()]).toEqual([false, true, false]);
    expect([hsl.isHex(), hsl.isRgb(), hsl.isHsl()]).toEqual([false, false, true]);
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['a non-color string', 'notacolor'],
    ['a 5-digit hex color', '#12345'],
    ['a malformed rgb color', 'rgb(1,2)'],
    ['an invalid hex digit', '#gg0000'],
  ])('rejects %s', (_label, value) => {
    expect(() => new ColorValueObject(value)).toThrow(InvalidColorException);
  });

  it('throws an exception with a code', () => {
    expect(() => new ColorValueObject('notacolor')).toThrow(
      expect.objectContaining({ code: InvalidColorException.CODE }),
    );
  });

  it('describes the failure reason', () => {
    expect(() => new ColorValueObject('')).toThrow('Invalid color: Color cannot be empty');
    expect(() => new ColorValueObject('notacolor')).toThrow(
      'Invalid color: Invalid color format. Supported formats: hex (#fff, #ffffff), rgb(r,g,b), hsl(h,s%,l%), or named colors',
    );
  });

  it('is equal to another instance with equal primitives', () => {
    expect(new ColorValueObject('#FF0000').equals(new ColorValueObject('#ff0000'))).toBe(true);
    expect(new ColorValueObject('#ff0000').equals(new ColorValueObject('#00ff00'))).toBe(false);
    expect(new ColorValueObject('#ff0000').equals(null)).toBe(false);
    expect(new ColorValueObject('#ff0000').equals(undefined)).toBe(false);
  });
});