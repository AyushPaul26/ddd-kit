import { ValueObject } from '../value-object.js';
import { InvalidTimezoneException } from './invalid-timezone.exception.js';

/** IANA-style timezone: trimmed before validation, with nestjs-kit's rules. */
export class TimezoneValueObject extends ValueObject<string> {
  private static readonly MIN_LENGTH = 3;
  private static readonly MAX_LENGTH = 50;

  // Common timezone identifiers for validation, verbatim from the reference. The check is
  // case-sensitive: the reference normalizes with trim only, never lowercasing.
  private static readonly COMMON_TIMEZONES = new Set([
    'UTC',
    'Europe/London',
    'Europe/Paris',
    'Europe/Madrid',
    'Europe/Berlin',
    'Europe/Rome',
    'Europe/Amsterdam',
    'Europe/Brussels',
    'Europe/Vienna',
    'Europe/Zurich',
    'Europe/Stockholm',
    'Europe/Oslo',
    'Europe/Copenhagen',
    'Europe/Helsinki',
    'Europe/Warsaw',
    'Europe/Prague',
    'Europe/Budapest',
    'Europe/Bucharest',
    'Europe/Sofia',
    'Europe/Athens',
    'Europe/Istanbul',
    'Europe/Moscow',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Toronto',
    'America/Vancouver',
    'America/Mexico_City',
    'America/Sao_Paulo',
    'America/Buenos_Aires',
    'America/Lima',
    'America/Bogota',
    'America/Caracas',
    'America/Santiago',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Singapore',
    'Asia/Bangkok',
    'Asia/Jakarta',
    'Asia/Manila',
    'Asia/Kolkata',
    'Asia/Dubai',
    'Asia/Tehran',
    'Asia/Riyadh',
    'Australia/Sydney',
    'Australia/Melbourne',
    'Australia/Perth',
    'Pacific/Auckland',
    'Pacific/Honolulu',
  ]);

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
    if (!TimezoneValueObject.COMMON_TIMEZONES.has(this._value)) throw new InvalidTimezoneException(`Timezone ${this._value} is not recognized as a valid timezone`);
  }

  toPrimitives(): string {
    return this._value;
  }
}