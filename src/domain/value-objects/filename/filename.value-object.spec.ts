import { describe, expect, it } from 'vitest';

import { FilenameValueObject } from './filename.value-object.js';
import { InvalidFilenameException } from './invalid-filename.exception.js';

describe('FilenameValueObject', () => {
  it('accepts a valid filename, trimmed', () => {
    const vo = new FilenameValueObject(' report.pdf ');

    expect(vo.value).toBe('report.pdf');
    expect(vo.toPrimitives()).toBe('report.pdf');
  });

  it('accepts a filename of exactly 255 characters', () => {
    const value = 'a'.repeat(255);

    expect(new FilenameValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['more than 255 characters', 'a'.repeat(256)],
    ['a single dot', '.'],
    ['a double dot', '..'],
    ['a forward slash', 'reports/2026.pdf'],
    ['a backslash', 'reports\\2026.pdf'],
    ['a null byte', 'report\u0000.pdf'],
    ['a control character', 'report\u001f.pdf'],
  ])('rejects %s', (_label, value) => {
    expect(() => new FilenameValueObject(value)).toThrow(InvalidFilenameException);
    expect(() => new FilenameValueObject(value)).toThrow(
      expect.objectContaining({ code: InvalidFilenameException.CODE }),
    );
  });

  it('reports the failure reason in the message', () => {
    expect(() => new FilenameValueObject('')).toThrow('Invalid filename: Filename cannot be empty');
  });

  it.each([
    ['report.PDF', 'pdf'],
    ['report.pdf', 'pdf'],
    ['.env', ''],
    ['archive.', ''],
    ['a.tar.gz', 'gz'],
    ['noextension', ''],
  ])('getExtension of %s is %o', (filename, expected) => {
    expect(new FilenameValueObject(filename).getExtension()).toBe(expected);
  });

  it('is equal to another instance with the same filename', () => {
    const a = new FilenameValueObject('report.pdf');

    expect(a.equals(new FilenameValueObject(' report.pdf '))).toBe(true);
    expect(a.equals(new FilenameValueObject('other.pdf'))).toBe(false);
  });
});