import { ValueObject } from '../value-object.js';
import { InvalidVectorException } from './invalid-vector.exception.js';

export interface IVectorValueObjectOptions {
  dimensions?: number;
}

/**
 * Vector of finite numbers with linear algebra helpers, ported from nestjs-kit: the components must form a
 * non-empty array, every component must be finite and, when `options.dimensions` is set, the length must
 * match. Every failure, including operations on vectors of different dimensions, is an
 * `InvalidVectorException`.
 */
export class VectorValueObject extends ValueObject<number[], IVectorValueObjectOptions> {
  constructor(value: number[], options: IVectorValueObjectOptions = {}) {
    // Copy the input so later mutation of the caller's array cannot change the value object; a non-array
    // passes through untouched so validate() can reject it.
    super(Array.isArray(value) ? [...value] : value, options);
  }

  get value(): number[] {
    return [...this._value];
  }

  get dimensions(): number {
    return this._value.length;
  }

  magnitude(): number {
    return Math.sqrt(this._value.reduce((sum, component) => sum + component * component, 0));
  }

  normalize(): VectorValueObject {
    const magnitude = this.magnitude();
    if (magnitude === 0) throw new InvalidVectorException('cannot normalize a zero vector');
    return new VectorValueObject(this._value.map((component) => component / magnitude));
  }

  dotProduct(other: VectorValueObject): number {
    this.checkSameDimensions(other);
    return this._value.reduce((sum, component, index) => sum + component * other._value[index]!, 0);
  }

  euclideanDistance(other: VectorValueObject): number {
    this.checkSameDimensions(other);
    const sumOfSquares = this._value.reduce(
      (sum, component, index) => sum + (component - other._value[index]!) ** 2,
      0,
    );
    return Math.sqrt(sumOfSquares);
  }

  cosineSimilarity(other: VectorValueObject): number {
    this.checkSameDimensions(other);
    const magnitudeProduct = this.magnitude() * other.magnitude();
    if (magnitudeProduct === 0) {
      throw new InvalidVectorException('cannot compute the cosine similarity with a zero vector');
    }
    return this.dotProduct(other) / magnitudeProduct;
  }

  protected validate(): void {
    if (!Array.isArray(this._value)) {
      throw new InvalidVectorException('value must be an array of numbers');
    }
    if (this._value.length === 0) {
      throw new InvalidVectorException('value must not be empty');
    }
    const { dimensions } = this.options;
    if (dimensions !== undefined && this._value.length !== dimensions) {
      throw new InvalidVectorException(`must have exactly ${dimensions} dimensions, got ${this._value.length}`);
    }
    this._value.forEach((component, index) => {
      if (!Number.isFinite(component)) {
        throw new InvalidVectorException(`component at index ${index} must be a finite number`);
      }
    });
  }

  toPrimitives(): readonly number[] {
    return [...this._value];
  }

  private checkSameDimensions(other: VectorValueObject): void {
    if (this._value.length !== other._value.length) {
      throw new InvalidVectorException(
        `cannot combine vectors of different dimensions (${this._value.length} and ${other._value.length})`,
      );
    }
  }
}