import { InvalidFilterFieldException } from '../../domain/querying/filter-field-registry/invalid-filter-field.exception.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { InvalidBooleanException } from '../../domain/value-objects/boolean/invalid-boolean.exception.js';
import { InvalidColorException } from '../../domain/value-objects/color/invalid-color.exception.js';
import { InvalidDateException } from '../../domain/value-objects/date/invalid-date.exception.js';
import { InvalidDimensionsException } from '../../domain/value-objects/dimensions/invalid-dimensions.exception.js';
import { InvalidEmailException } from '../../domain/value-objects/email/invalid-email.exception.js';
import { InvalidEnumException } from '../../domain/value-objects/enum/invalid-enum.exception.js';
import { FieldIsRequiredException } from '../../domain/value-objects/field-is-required.exception.js';
import { InvalidFilenameException } from '../../domain/value-objects/filename/invalid-filename.exception.js';
import { InvalidHexException } from '../../domain/value-objects/hex/invalid-hex.exception.js';
import { InvalidIpException } from '../../domain/value-objects/ip/invalid-ip.exception.js';
import { InvalidJsonException } from '../../domain/value-objects/json/invalid-json.exception.js';
import { InvalidLengthUnitException } from '../../domain/value-objects/length-unit/invalid-length-unit.exception.js';
import { InvalidLocaleException } from '../../domain/value-objects/locale/invalid-locale.exception.js';
import { InvalidMimeTypeException } from '../../domain/value-objects/mime-type/invalid-mime-type.exception.js';
import { InvalidNumberException } from '../../domain/value-objects/number/invalid-number.exception.js';
import { InvalidNumericRangeException } from '../../domain/value-objects/numeric-range/invalid-numeric-range.exception.js';
import { InvalidPhoneException } from '../../domain/value-objects/phone/invalid-phone.exception.js';
import { InvalidPhoneCodeException } from '../../domain/value-objects/phone-code/invalid-phone-code.exception.js';
import { InvalidSlugException } from '../../domain/value-objects/slug/invalid-slug.exception.js';
import { InvalidStringException } from '../../domain/value-objects/string/invalid-string.exception.js';
import { InvalidTimezoneException } from '../../domain/value-objects/timezone/invalid-timezone.exception.js';
import { InvalidUrlException } from '../../domain/value-objects/url/invalid-url.exception.js';
import { InvalidUuidException } from '../../domain/value-objects/uuid/invalid-uuid.exception.js';
import { InvalidVectorException } from '../../domain/value-objects/vector/invalid-vector.exception.js';
import { UnauthenticatedException } from '../auth/unauthenticated.exception.js';
import { InvalidRequestException } from './invalid-request.exception.js';

const UNREGISTERED_STATUS = 500;

/** The codes of the kit's own exceptions. A context can override any of them. */
const KIT_STATUSES: Readonly<Record<string, number>> = {
  [InvalidBooleanException.CODE]: 400,
  [InvalidColorException.CODE]: 400,
  [InvalidDateException.CODE]: 400,
  [InvalidDimensionsException.CODE]: 400,
  [InvalidEmailException.CODE]: 400,
  [InvalidEnumException.CODE]: 400,
  [InvalidFilenameException.CODE]: 400,
  [InvalidHexException.CODE]: 400,
  [InvalidIpException.CODE]: 400,
  [InvalidJsonException.CODE]: 400,
  [InvalidLengthUnitException.CODE]: 400,
  [InvalidLocaleException.CODE]: 400,
  [InvalidMimeTypeException.CODE]: 400,
  [InvalidNumberException.CODE]: 400,
  [InvalidNumericRangeException.CODE]: 400,
  [InvalidPhoneException.CODE]: 400,
  [InvalidPhoneCodeException.CODE]: 400,
  [InvalidSlugException.CODE]: 400,
  [InvalidStringException.CODE]: 400,
  [InvalidTimezoneException.CODE]: 400,
  [InvalidUrlException.CODE]: 400,
  [InvalidUuidException.CODE]: 400,
  [InvalidVectorException.CODE]: 400,
  [InvalidFilterFieldException.CODE]: 400,
  [FieldIsRequiredException.CODE]: 400,
  [InvalidRequestException.CODE]: 400,
  [UnauthenticatedException.CODE]: 401,
  [VersionConflictException.CODE]: 409,
};

/**
 * Maps exception codes to HTTP statuses, so exceptions never know about HTTP. Starts with the kit's
 * codes; each bounded context registers its own. Unregistered codes answer 500.
 */
export class ErrorStatusRegistry {
  private readonly statuses = new Map<string, number>();

  constructor(statuses: Readonly<Record<string, number>> = {}) {
    for (const [code, status] of Object.entries({ ...KIT_STATUSES, ...statuses })) this.register(code, status);
  }

  /** Throws `RangeError` when `status` is not an integer between 400 and 599. */
  register(code: string, status: number): void {
    if (!Number.isInteger(status) || status < 400 || status > 599) {
      throw new RangeError(`Status for ${code} must be an integer between 400 and 599, got ${status}`);
    }
    this.statuses.set(code, status);
  }

  statusOf(code: string): number {
    return this.statuses.get(code) ?? UNREGISTERED_STATUS;
  }
}
