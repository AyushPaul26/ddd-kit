import { describe, expect, it } from 'vitest';

import { SlugValueObject } from './slug.value-object.js';
import { InvalidSlugException } from './invalid-slug.exception.js';

describe('SlugValueObject', () => {
  it('accepts a valid slug', () => {
    const vo = new SlugValueObject('test-slug');

    expect(vo.value).toBe('test-slug');
    expect(vo.toPrimitives()).toBe('test-slug');
  });

  it.each([
    ['a single character', 'a'],
    ['digits and hyphens', 'product-42'],
    ['the reference valid slugs', 'hello-world'],
    ['the reference valid slugs', 'test-slug-here'],
    ['the reference valid slugs', 'hello-world-test'],
    ['the maximum length of 100 characters', 'a'.repeat(100)],
  ])('accepts %s', (_label, value) => {
    expect(new SlugValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['only hyphens', '---'],
    ['an invalid slug format', 'Invalid Slug!'],
    ['a slug starting with hyphen', '-test-slug'],
    ['a slug ending with hyphen', 'test-slug-'],
    ['an uppercase slug', 'Test-Slug'],
    ['a slug longer than 100 characters', 'a'.repeat(101)],
  ])('rejects %s', (_label, value) => {
    expect(() => new SlugValueObject(value)).toThrow(InvalidSlugException);
  });

  it('throws an exception with a code', () => {
    expect(() => new SlugValueObject('')).toThrow(expect.objectContaining({ code: InvalidSlugException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new SlugValueObject('')).toThrow('Invalid slug: Slug cannot be empty or contain only hyphens');
    expect(() => new SlugValueObject('---')).toThrow('Invalid slug: Slug cannot be empty or contain only hyphens');
    expect(() => new SlugValueObject('Invalid Slug!')).toThrow(
      'Invalid slug: Slug must contain only lowercase letters, numbers, and hyphens',
    );
    expect(() => new SlugValueObject('a'.repeat(101))).toThrow('Invalid slug: length must be at most 100');
  });

  it('trims the value before validating', () => {
    expect(new SlugValueObject('  test-slug  ').value).toBe('test-slug');
  });

  it('is equal to another instance with the same slug', () => {
    const a = new SlugValueObject('test-slug');

    expect(a.equals(new SlugValueObject('test-slug'))).toBe(true);
    expect(a.equals(new SlugValueObject('other-slug'))).toBe(false);
  });
});