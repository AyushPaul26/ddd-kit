import { describe, expect, it } from 'vitest';

import { MimeTypeValueObject } from './mime-type.value-object.js';
import { InvalidMimeTypeException } from './invalid-mime-type.exception.js';

describe('MimeTypeValueObject', () => {
  it('accepts a valid mime type, trimmed and lowercased', () => {
    const vo = new MimeTypeValueObject(' Image/PNG ');

    expect(vo.value).toBe('image/png');
    expect(vo.toPrimitives()).toBe('image/png');
  });

  it('accepts a mime type of exactly 255 characters', () => {
    const value = `${'a'.repeat(100)}/${'b'.repeat(154)}`;

    expect(new MimeTypeValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['more than 255 characters', `${'a'.repeat(100)}/${'b'.repeat(155)}`],
    ['a type with no subtype', 'image/'],
    ['a subtype with no type', '/png'],
    ['a type with no slash', 'image'],
    ['two slashes', 'image/png/x'],
    ['a space instead of a slash', 'image png'],
    ['a leading dash in the type', '-image/png'],
  ])('rejects %s', (_label, value) => {
    expect(() => new MimeTypeValueObject(value)).toThrow(InvalidMimeTypeException);
    expect(() => new MimeTypeValueObject(value)).toThrow(
      expect.objectContaining({ code: InvalidMimeTypeException.CODE }),
    );
  });

  it('reports the failure reason in the message', () => {
    expect(() => new MimeTypeValueObject('')).toThrow('Invalid MIME type: MIME type cannot be empty');
  });

  it.each([
    ['image/png', 'image', 'png'],
    ['application/vnd.ms-excel', 'application', 'vnd.ms-excel'],
    ['application/ld+json', 'application', 'ld+json'],
    [' Image/PNG ', 'image', 'png'],
  ])('getType/getSubtype of %s are %s and %s', (value, type, subtype) => {
    const vo = new MimeTypeValueObject(value);

    expect(vo.getType()).toBe(type);
    expect(vo.getSubtype()).toBe(subtype);
  });

  it('is equal to another instance with the same mime type', () => {
    const a = new MimeTypeValueObject('image/png');

    expect(a.equals(new MimeTypeValueObject(' Image/PNG '))).toBe(true);
    expect(a.equals(new MimeTypeValueObject('application/pdf'))).toBe(false);
  });
});