import { ValueObject } from '../value-object.js';
import { InvalidTimezoneException } from './invalid-timezone.exception.js';

/**
 * IANA timezone: trimmed before validation, case-sensitive, and kept as written (an alias such as
 * `Etc/UTC` is not replaced by its canonical zone). Zones are the ones the runtime's `Intl` knows.
 */
export class TimezoneValueObject extends ValueObject<string> {
  // Every segment of a zone name starts with a capital. Intl ignores case and also takes UTC offsets
  // ('+01:00'), which are not zones.
  private static readonly ZONE_NAME_PATTERN = /^[A-Z][\w+-]*(?:\/[A-Z][\w+-]*)*$/;
  private static readonly MIN_LENGTH = 2;
  private static readonly MAX_LENGTH = 50;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the length error instead of a TypeError.
    super((value ?? '').trim());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (this._value.length < TimezoneValueObject.MIN_LENGTH) throw new InvalidTimezoneException(`length must be at least ${TimezoneValueObject.MIN_LENGTH}`);
    if (this._value.length > TimezoneValueObject.MAX_LENGTH) throw new InvalidTimezoneException(`length must be at most ${TimezoneValueObject.MAX_LENGTH}`);
    if (!TimezoneValueObject.isKnown(this._value)) throw new InvalidTimezoneException(`Timezone ${this._value} is not recognized as a valid timezone`);
  }

  private static isKnown(timezone: string): boolean {
    if (!TimezoneValueObject.ZONE_NAME_PATTERN.test(timezone)) return false;

    try {
      const { timeZone } = new Intl.DateTimeFormat('en', { timeZone: timezone }).resolvedOptions();
      // An alias resolves to another name; the same name in another case ('EUROPE/MADRID') is a wrong spelling.
      return timeZone === timezone || timeZone.toLowerCase() !== timezone.toLowerCase();
    } catch {
      return false;
    }
  }

  toPrimitives(): string {
    return this._value;
  }
}