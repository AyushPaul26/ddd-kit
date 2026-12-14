import { describe, expect, it } from 'vitest';

import { UrlValueObject } from './url.value-object.js';
import { InvalidUrlException } from './invalid-url.exception.js';

describe('UrlValueObject', () => {
  it('accepts a valid http URL', () => {
    const vo = new UrlValueObject('http://example.com');

    expect(vo.value).toBe('http://example.com');
    expect(vo.toPrimitives()).toBe('http://example.com');
  });

  it('accepts a valid https URL with path and query', () => {
    expect(new UrlValueObject('https://example.com/path?q=1').value).toBe('https://example.com/path?q=1');
  });

  it.each([
    ['an empty string', ''],
    ['a URL with another scheme', 'ftp://example.com'],
    ['a bare host without scheme', 'example.com'],
    ['an uppercase scheme', 'HTTP://example.com'],
  ])('rejects %s', (_label, value) => {
    expect(() => new UrlValueObject(value)).toThrow(InvalidUrlException);
  });

  it('throws an exception with a code', () => {
    expect(() => new UrlValueObject('')).toThrow(expect.objectContaining({ code: InvalidUrlException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new UrlValueObject('')).toThrow('Invalid URL: URL cannot be empty');
    expect(() => new UrlValueObject('ftp://example.com')).toThrow('Invalid URL: URL must start with http');
  });

  it('is equal to another instance with the same URL', () => {
    const a = new UrlValueObject('http://example.com');

    expect(a.equals(new UrlValueObject('http://example.com'))).toBe(true);
    expect(a.equals(new UrlValueObject('http://other.com'))).toBe(false);
  });
});