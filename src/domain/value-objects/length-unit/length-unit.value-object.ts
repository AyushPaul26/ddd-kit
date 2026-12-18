import { EnumValueObject } from '../enum/enum.value-object.js';
import { InvalidLengthUnitException } from './invalid-length-unit.exception.js';

/** The five length units of nestjs-kit's LengthUnitEnum, verbatim: the string values equal the names. */
export const LENGTH_UNITS = ['MILLIMETER', 'CENTIMETER', 'METER', 'INCH', 'FOOT'] as const;

export type LengthUnit = (typeof LENGTH_UNITS)[number];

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