import { EnumValueObject } from '../enum/enum.value-object.js';
import { InvalidLengthUnitException } from './invalid-length-unit.exception.js';
import { LENGTH_UNITS, type LengthUnit } from './length-units.constants.js';

/** Length unit: one of nestjs-kit's five units, validated case-sensitively. */
export class LengthUnitValueObject extends EnumValueObject<LengthUnit> {
  constructor(value: string) {
    // The cast never escapes: validate() runs inside super() and rejects anything outside LENGTH_UNITS.
    super(value as LengthUnit, { values: LENGTH_UNITS });
  }

  protected validate(): void {
    if (!LENGTH_UNITS.includes(this._value)) {
      throw new InvalidLengthUnitException(`value must be one of: ${LENGTH_UNITS.join(', ')}`);
    }
  }
}