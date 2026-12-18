import { LENGTH_UNITS, type LengthUnit } from '../length-unit/length-unit.value-object.js';
import { ValueObject } from '../value-object.js';
import { InvalidDimensionsException } from './invalid-dimensions.exception.js';

export interface IDimensionsInput {
  length: number;
  width: number;
  height: number;
  unit: string;
}

export interface IDimensionsValueObjectOptions {
  min?: number;
  max?: number;
  allowDecimals?: boolean;
  precision?: number;
}

// Composite primitives must be a type alias: an interface has no index signature and is not assignable to ValueObjectPrimitives.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
type DimensionsValue = {
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly unit: LengthUnit;
};

/**
 * 3D dimensions with a length unit, ported from nestjs-kit: every dimension must be present, finite and
 * greater than 0, within `min`/`max`, integer when `allowDecimals` is false and limited to `precision`
 * decimal places. An unknown unit fails as `InvalidDimensionsException`, never as `InvalidLengthUnitException`.
 */
export class DimensionsValueObject extends ValueObject<DimensionsValue, IDimensionsValueObjectOptions> {
  constructor(dimensions: IDimensionsInput, options: IDimensionsValueObjectOptions = {}) {
    // The cast never escapes: validate() runs inside super() and rejects units outside LENGTH_UNITS.
    super({ ...dimensions, unit: dimensions.unit as LengthUnit }, options);
  }

  get length(): number {
    return this._value.length;
  }

  get width(): number {
    return this._value.width;
  }

  get height(): number {
    return this._value.height;
  }

  get unit(): LengthUnit {
    return this._value.unit;
  }

  get value(): DimensionsValue {
    return this._value;
  }

  getVolume(): number {
    return this._value.length * this._value.width * this._value.height;
  }

  getBaseArea(): number {
    return this._value.length * this._value.width;
  }

  getSurfaceArea(): number {
    const { length, width, height } = this._value;
    return 2 * (length * width + length * height + width * height);
  }

  getLateralSurfaceArea(): number {
    const { length, width, height } = this._value;
    return 2 * height * (length + width);
  }

  getLongestDimension(): number {
    return Math.max(this._value.length, this._value.width, this._value.height);
  }

  getShortestDimension(): number {
    return Math.min(this._value.length, this._value.width, this._value.height);
  }

  isCube(): boolean {
    const { length, width, height } = this._value;
    return length === width && width === height;
  }

  protected validate(): void {
    const { length, width, height, unit } = this._value;
    if (length === null || length === undefined) throw new InvalidDimensionsException('Length is required');
    if (width === null || width === undefined) throw new InvalidDimensionsException('Width is required');
    if (height === null || height === undefined) throw new InvalidDimensionsException('Height is required');
    if (typeof unit !== 'string' || unit.trim() === '') throw new InvalidDimensionsException('Unit is required');
    if (!LENGTH_UNITS.includes(unit)) {
      throw new InvalidDimensionsException(`unit must be one of: ${LENGTH_UNITS.join(', ')}`);
    }
    this.validateDimension(length, 'length');
    this.validateDimension(width, 'width');
    this.validateDimension(height, 'height');
  }

  private validateDimension(value: number, dimensionName: string): void {
    if (!Number.isFinite(value)) throw new InvalidDimensionsException(`${dimensionName} must be finite`);
    const { min, max, allowDecimals, precision } = this.options;
    if (min !== undefined && value < min) {
      throw new InvalidDimensionsException(`${dimensionName} must be at least ${min}`);
    }
    if (max !== undefined && value > max) {
      throw new InvalidDimensionsException(`${dimensionName} must be at most ${max}`);
    }
    if (value <= 0) throw new InvalidDimensionsException(`${dimensionName} must be greater than 0`);
    if (allowDecimals === false && !Number.isInteger(value)) {
      throw new InvalidDimensionsException(`${dimensionName} must be an integer`);
    }
    if (precision !== undefined) {
      const decimalPlaces = (value.toString().split('.')[1] || '').length;
      if (decimalPlaces > precision) {
        throw new InvalidDimensionsException(
          `${dimensionName} cannot have more than ${precision} decimal places`,
        );
      }
    }
  }

  toPrimitives(): DimensionsValue {
    return {
      length: this._value.length,
      width: this._value.width,
      height: this._value.height,
      unit: this._value.unit,
    };
  }
}