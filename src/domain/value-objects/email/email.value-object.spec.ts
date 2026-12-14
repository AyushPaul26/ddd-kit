import { describe, expect, it } from 'vitest';

import { EmailValueObject } from './email.value-object.js';
import { InvalidEmailException } from './invalid-email.exception.js';

describe('EmailValueObject', () => {
  it('accepts a valid email, lowercased and trimmed', () => {
    const vo = new EmailValueObject(' User@Example.COM ');

    expect(vo.value).toBe('user@example.com');
    expect(vo.toPrimitives()).toBe('user@example.com');
  });

  it('accepts subdomains and plus tags', () => {
    expect(new EmailValueObject('user@mail.example.com').value).toBe('user@mail.example.com');
    expect(new EmailValueObject('user+tag@example.com').value).toBe('user+tag@example.com');
  });

  it.each([
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
    ['a string without @', 'invalid'],
    ['a missing local part', '@example.com'],
    ['a missing domain', 'test@'],
    ['a domain starting with a dot', 'test@.com'],
    ['more than 254 characters', 'a'.repeat(250) + '@example.com'],
    ['a local part longer than 64 characters', 'a'.repeat(65) + '@example.com'],
  ])('rejects %s', (_label, value) => {
    expect(() => new EmailValueObject(value)).toThrow(InvalidEmailException);
  });

  it('throws an exception with a code', () => {
    expect(() => new EmailValueObject('')).toThrow(expect.objectContaining({ code: InvalidEmailException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new EmailValueObject('')).toThrow('Invalid email: Email cannot be empty');
  });

  it('is equal to another instance with the same normalized email', () => {
    const a = new EmailValueObject('TEST@EXAMPLE.COM');

    expect(a.equals(new EmailValueObject('test@example.com'))).toBe(true);
    expect(a.equals(new EmailValueObject('other@example.com'))).toBe(false);
  });
});