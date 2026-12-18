import { describe, expect, it } from 'vitest';

import { InvalidVectorException } from './invalid-vector.exception.js';
import { VectorValueObject } from './vector.value-object.js';

describe('VectorValueObject', () => {
  it('builds from components and exposes them', () => {
    const vector = new VectorValueObject([3, 4]);

    expect(vector.dimensions).toBe(2);
    expect(vector.value).toEqual([3, 4]);
    expect(vector.toPrimitives()).toEqual([3, 4]);
  });

  it('computes magnitude, normalization, dot product, distance and cosine similarity', () => {
    const vector = new VectorValueObject([3, 4]);

    expect(vector.magnitude()).toBe(5);
    expect(vector.normalize().value).toEqual([0.6, 0.8]);
    expect(vector.dotProduct(new VectorValueObject([1, 2]))).toBe(11);
    expect(vector.euclideanDistance(new VectorValueObject([0, 0]))).toBe(5);
    expect(new VectorValueObject([1, 0]).cosineSimilarity(new VectorValueObject([0, 1]))).toBeCloseTo(0);
    expect(vector.cosineSimilarity(vector)).toBeCloseTo(1);
  });

  it('accepts a vector that matches options.dimensions', () => {
    const vector = new VectorValueObject([1, 2, 3], { dimensions: 3 });

    expect(vector.dimensions).toBe(3);
  });

  it.each([
    ['an empty array', []],
    ['a string', '3,4' as unknown as number[]],
    ['null', null as unknown as number[]],
    ['a NaN component', [1, Number.NaN]],
    ['an infinite component', [1, Number.POSITIVE_INFINITY]],
  ])('rejects %s', (_label, value) => {
    expect(() => new VectorValueObject(value)).toThrow(InvalidVectorException);
    expect(() => new VectorValueObject(value)).toThrow(
      expect.objectContaining({ code: InvalidVectorException.CODE }),
    );
  });

  it('rejects a length that differs from options.dimensions', () => {
    expect(() => new VectorValueObject([1, 2], { dimensions: 3 })).toThrow(InvalidVectorException);
    expect(() => new VectorValueObject([1, 2], { dimensions: 3 })).toThrow(
      expect.objectContaining({ code: InvalidVectorException.CODE }),
    );
  });

  it.each([
    ['normalize of a zero vector', () => new VectorValueObject([0, 0]).normalize()],
    [
      'cosine similarity with a zero vector',
      () => new VectorValueObject([0, 0]).cosineSimilarity(new VectorValueObject([1, 0])),
    ],
    [
      'cosine similarity of a zero vector',
      () => new VectorValueObject([1, 0]).cosineSimilarity(new VectorValueObject([0, 0])),
    ],
    [
      'dot product of vectors with different dimensions',
      () => new VectorValueObject([1, 2]).dotProduct(new VectorValueObject([1, 2, 3])),
    ],
    [
      'distance between vectors with different dimensions',
      () => new VectorValueObject([1, 2]).euclideanDistance(new VectorValueObject([1, 2, 3])),
    ],
    [
      'cosine similarity of vectors with different dimensions',
      () => new VectorValueObject([1, 2]).cosineSimilarity(new VectorValueObject([1, 2, 3])),
    ],
  ])('rejects %s', (_label, operation) => {
    expect(operation).toThrow(InvalidVectorException);
    expect(operation).toThrow(expect.objectContaining({ code: InvalidVectorException.CODE }));
  });

  it('reports the failure reason in the message', () => {
    expect(() => new VectorValueObject([])).toThrow('Invalid vector: value must not be empty');
    expect(() => new VectorValueObject([1, 2], { dimensions: 3 })).toThrow(
      'Invalid vector: must have exactly 3 dimensions, got 2',
    );
    expect(() => new VectorValueObject([1, 2]).dotProduct(new VectorValueObject([1, 2, 3]))).toThrow(
      'Invalid vector: cannot combine vectors of different dimensions (2 and 3)',
    );
  });

  it('copies the input array, so later mutation does not change the value object', () => {
    const components = [3, 4];
    const vector = new VectorValueObject(components);

    components[0] = 99;

    expect(vector.value).toEqual([3, 4]);
  });

  it('returns a copy from the value getter', () => {
    const vector = new VectorValueObject([3, 4]);

    vector.value[0] = 99;

    expect(vector.value).toEqual([3, 4]);
  });

  it('is equal to another vector with the same components', () => {
    const vector = new VectorValueObject([1, 2, 3]);

    expect(vector.equals(new VectorValueObject([1, 2, 3]))).toBe(true);
    expect(vector.equals(new VectorValueObject([3, 2, 1]))).toBe(false);
    expect(vector.equals(new VectorValueObject([1, 2]))).toBe(false);
  });
});