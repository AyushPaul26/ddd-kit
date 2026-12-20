import { describe, expect, it } from 'vitest';

import { InvalidJsonException } from './invalid-json.exception.js';
import { JsonValueObject } from './json.value-object.js';

describe('JsonValueObject', () => {
  it('accepts a plain object', () => {
    const vo = new JsonValueObject({ name: 'ana', age: 30 });

    expect(vo.value).toEqual({ name: 'ana', age: 30 });
    expect(vo.toPrimitives()).toBe('{"name":"ana","age":30}');
  });

  it('parses a JSON string into the same object', () => {
    const vo = new JsonValueObject('{"name":"ana","age":30}');

    expect(vo.value).toEqual({ name: 'ana', age: 30 });
    expect(vo.toPrimitives()).toBe('{"name":"ana","age":30}');
  });

  it('treats nullish input as an empty object', () => {
    expect(new JsonValueObject().isEmpty()).toBe(true);
    expect(new JsonValueObject(null as unknown as Record<string, unknown>).isEmpty()).toBe(true);
  });

  it.each([
    ['an invalid JSON string', '{oops'],
    ['a JSON string of an array', '[1,2]'],
    ['an array value', [1, 2] as unknown as Record<string, unknown>],
    ['a primitive value', 42 as unknown as Record<string, unknown>],
  ])('rejects %s', (_label, value) => {
    expect(() => new JsonValueObject(value)).toThrow(InvalidJsonException);
  });

  it('rejects an empty object only when allowEmpty is false', () => {
    expect(() => new JsonValueObject({})).not.toThrow();
    expect(() => new JsonValueObject({}, { allowEmpty: false })).toThrow(InvalidJsonException);
    expect(() => new JsonValueObject({}, { allowEmpty: false })).toThrow(
      expect.objectContaining({ message: 'Invalid JSON: JSON cannot be empty' }),
    );
  });

  it.each([
    ['a depth violation', { a: { b: { c: 1 } } }, { maxDepth: 2 }],
    ['a missing required key', { a: 1 }, { requiredKeys: ['a', 'b'] }],
    ['a disallowed key', { a: 1, b: 2 }, { allowedKeys: ['a'] }],
    ['a schema mismatch', { a: 1 }, { schema: { a: 'string' } }],
    ['a missing schema key', { a: 1 }, { schema: { a: 'number', tags: 'array' } }],
  ])('rejects %s', (_label, value, options) => {
    expect(() => new JsonValueObject(value, options)).toThrow(InvalidJsonException);
  });

  it('accepts a value that satisfies its schema', () => {
    expect(() => new JsonValueObject({ a: 1, tags: ['x'] }, { schema: { a: 'number', tags: 'array' } })).not.toThrow();
  });

  it('throws an exception with a code', () => {
    expect(() => new JsonValueObject('[1,2]')).toThrow(expect.objectContaining({ code: InvalidJsonException.CODE }));
  });

  it('formats and inspects the value', () => {
    const vo = new JsonValueObject({ a: 1, b: { c: 2 } });

    expect(vo.toString()).toBe('{"a":1,"b":{"c":2}}');
    expect(vo.toString(true)).toBe('{\n  "a": 1,\n  "b": {\n    "c": 2\n  }\n}');
    expect(vo.size()).toBe(2);
    expect(vo.hasKey('b')).toBe(true);
    expect(vo.get('a')).toBe(1);
    expect(vo.getOrDefault('missing', 'fallback')).toBe('fallback');
    expect(vo.keys()).toEqual(['a', 'b']);
    expect(vo.values()).toEqual([1, { c: 2 }]);
    expect(vo.entries()).toEqual([
      ['a', 1],
      ['b', { c: 2 }],
    ]);
    expect(vo.getNested('b.c')).toBe(2);
    expect(vo.validateSchema({ a: 'number' })).toBe(true);
  });

  it('merges shallowly or deeply', () => {
    const base = new JsonValueObject({ a: { x: 1 }, b: 1 });
    const other = new JsonValueObject({ a: { y: 2 } });

    expect(base.merge(other).value).toEqual({ a: { y: 2 }, b: 1 });
    expect(base.merge(other, true).value).toEqual({ a: { x: 1, y: 2 }, b: 1 });
  });

  it('picks, omits, transforms and filters into new instances', () => {
    const vo = new JsonValueObject({ a: 1, b: 2, c: 3 });

    expect(vo.pick(['a', 'c']).value).toEqual({ a: 1, c: 3 });
    expect(vo.omit(['b']).value).toEqual({ a: 1, c: 3 });
    expect(vo.transform((key, value) => [key.toUpperCase(), value]).value).toEqual({ A: 1, B: 2, C: 3 });
    expect(vo.filter((_key, value) => typeof value === 'number' && value > 1).value).toEqual({ b: 2, c: 3 });
    expect(vo.value).toEqual({ a: 1, b: 2, c: 3 });
  });

  it('sets nested values without mutating the original', () => {
    const vo = new JsonValueObject({ user: { name: 'ana' } });
    const updated = vo.setNested('user.age', 30);

    expect(updated.getNested('user.age')).toBe(30);
    expect(vo.getNested('user.age')).toBeUndefined();
  });

  it('clones deeply', () => {
    const vo = new JsonValueObject({ a: { b: 1 } });
    const clone = vo.clone(true);

    expect(clone.value).toEqual(vo.value);
    expect(clone.value.a).not.toBe(vo.value.a);
  });

  it('is equal to another instance with equal primitives', () => {
    expect(new JsonValueObject({ a: 1 }).equals(new JsonValueObject({ a: 1 }))).toBe(true);
    expect(new JsonValueObject({ a: 1 }).equals(new JsonValueObject({ a: 2 }))).toBe(false);
    expect(new JsonValueObject({ a: 1 }).equals(null)).toBe(false);
  });
});