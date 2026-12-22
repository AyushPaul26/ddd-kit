/** The five length units of nestjs-kit's LengthUnitEnum, verbatim: the string values equal the names. */
export const LENGTH_UNITS = ['MILLIMETER', 'CENTIMETER', 'METER', 'INCH', 'FOOT'] as const;

export type LengthUnit = (typeof LENGTH_UNITS)[number];