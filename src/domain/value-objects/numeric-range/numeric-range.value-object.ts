import { ValueObject } from '../value-object.js';
import { InvalidNumericRangeException } from './invalid-numeric-range.exception.js';

// Composite primitives must be a type alias: an interface has no index signature and is not assignable to ValueObjectPrimitives.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
type NumericRangeBounds = { readonly min: number; readonly max: number };

/** A numeric range with inclusive bounds: both must be finite, `min === max` is allowed. */
export class NumericRangeValueObject extends ValueObject<NumericRangeBounds> {
  constructor(bounds: NumericRangeBounds) {
    super(bounds);
  }

  get min(): number {
    return this._value.min;
  }

  get max(): number {
    return this._value.max;
  }

  get value(): NumericRangeBounds {
    return this._value;
  }

  protected validate(): void {
    const { min, max } = this._value;
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      throw new InvalidNumericRangeException('min and max must be finite numbers');
    }
    if (min > max) {
      throw new InvalidNumericRangeException('min cannot be greater than max');
    }
  }

  toPrimitives(): NumericRangeBounds {
    return { min: this._value.min, max: this._value.max };
  }
}