import { describe, expect, it } from 'vitest';

import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { InvalidFilterFieldException } from '../../domain/querying/filter-field-registry/invalid-filter-field.exception.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { DomainException } from '../../domain/value-objects/domain.exception.js';
import { FieldIsRequiredException } from '../../domain/value-objects/field-is-required.exception.js';
import { InvalidBooleanException } from '../../domain/value-objects/boolean/invalid-boolean.exception.js';
import { InvalidDateException } from '../../domain/value-objects/date/invalid-date.exception.js';
import { InvalidDimensionsException } from '../../domain/value-objects/dimensions/invalid-dimensions.exception.js';
import { InvalidEmailException } from '../../domain/value-objects/email/invalid-email.exception.js';
import { InvalidEnumException } from '../../domain/value-objects/enum/invalid-enum.exception.js';
import { InvalidFilenameException } from '../../domain/value-objects/filename/invalid-filename.exception.js';
import { InvalidIpException } from '../../domain/value-objects/ip/invalid-ip.exception.js';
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
import { ErrorStatusRegistry } from './error-status-registry.js';
import { InvalidRequestException } from './invalid-request.exception.js';
import { PROBLEM_JSON_MEDIA_TYPE } from './problem-json-media-type.constants.js';
import { toProblemDetails } from './problem-details.js';

class OrderNotFoundException extends ApplicationException<typeof OrderNotFoundException.CODE> {
  static readonly CODE = 'ORDER_NOT_FOUND';

  constructor() {
    super(OrderNotFoundException.CODE, 'Order not found: 42');
  }
}

class OrderAlreadyShippedException extends DomainException<typeof OrderAlreadyShippedException.CODE> {
  static readonly CODE = 'ORDER_ALREADY_SHIPPED';

  constructor() {
    super(OrderAlreadyShippedException.CODE, 'Order 42 is already shipped');
  }
}

describe('ErrorStatusRegistry', () => {
  it.each([
    InvalidBooleanException.CODE,
    InvalidDateException.CODE,
    InvalidDimensionsException.CODE,
    InvalidEmailException.CODE,
    InvalidEnumException.CODE,
    InvalidFilenameException.CODE,
    InvalidIpException.CODE,
    InvalidLengthUnitException.CODE,
    InvalidLocaleException.CODE,
    InvalidMimeTypeException.CODE,
    InvalidNumberException.CODE,
    InvalidNumericRangeException.CODE,
    InvalidPhoneException.CODE,
    InvalidPhoneCodeException.CODE,
    InvalidSlugException.CODE,
    InvalidStringException.CODE,
    InvalidTimezoneException.CODE,
    InvalidUrlException.CODE,
    InvalidUuidException.CODE,
    InvalidVectorException.CODE,
    InvalidFilterFieldException.CODE,
    FieldIsRequiredException.CODE,
    InvalidRequestException.CODE,
  ])('maps the kit code %s to 400', (code) => {
    expect(new ErrorStatusRegistry().statusOf(code)).toBe(400);
  });

  it('maps a version conflict to 409', () => {
    expect(new ErrorStatusRegistry().statusOf(VersionConflictException.CODE)).toBe(409);
  });

  it('maps an unregistered code to 500', () => {
    expect(new ErrorStatusRegistry().statusOf('SOMETHING_ELSE')).toBe(500);
  });

  it('takes the codes of a context, from the constructor or one by one', () => {
    const registry = new ErrorStatusRegistry({ [OrderNotFoundException.CODE]: 404 });
    registry.register(OrderAlreadyShippedException.CODE, 409);

    expect(registry.statusOf(OrderNotFoundException.CODE)).toBe(404);
    expect(registry.statusOf(OrderAlreadyShippedException.CODE)).toBe(409);
    expect(registry.statusOf(InvalidUuidException.CODE)).toBe(400);
  });

  it('lets a context override a kit code', () => {
    const registry = new ErrorStatusRegistry({ [InvalidUuidException.CODE]: 404 });

    expect(registry.statusOf(InvalidUuidException.CODE)).toBe(404);
  });

  it.each([200, 399, 600, 404.5])('refuses %s, which is not an error status', (status) => {
    expect(() => new ErrorStatusRegistry().register('X', status)).toThrow(RangeError);
  });
});

describe('toProblemDetails', () => {
  const registry = new ErrorStatusRegistry({ [OrderNotFoundException.CODE]: 404 });

  it('uses the application/problem+json media type', () => {
    expect(PROBLEM_JSON_MEDIA_TYPE).toBe('application/problem+json');
  });

  it('describes an application exception with its registered status and its code', () => {
    expect(toProblemDetails(new OrderNotFoundException(), { registry, instance: '/orders/42' })).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'Order not found: 42',
      instance: '/orders/42',
      code: 'ORDER_NOT_FOUND',
    });
  });

  it('describes a kit domain exception as a 400', () => {
    expect(toProblemDetails(new InvalidUuidException('value is not a well-formed UUID'), { registry })).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid UUID: value is not a well-formed UUID',
      code: 'INVALID_UUID',
    });
  });

  it('describes a rejected token as a 401 without the reason it was rejected', () => {
    const cause = new Error('jwt expired');
    const error = new UnauthenticatedException({ cause });

    expect(error.cause).toBe(cause);
    expect(toProblemDetails(error, { registry: new ErrorStatusRegistry() })).toEqual({
      type: 'about:blank',
      title: 'Unauthorized',
      status: 401,
      detail: 'A valid token is required',
      code: 'UNAUTHENTICATED',
    });
  });

  it('hides the message of an unregistered exception behind a 500, and keeps its code', () => {
    expect(toProblemDetails(new OrderAlreadyShippedException(), { registry })).toEqual({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      code: 'ORDER_ALREADY_SHIPPED',
    });
  });

  it.each([new Error('database password is wrong'), 'a string', undefined])(
    'describes anything else as a 500 with code INTERNAL_ERROR and no details',
    (error) => {
      expect(toProblemDetails(error, { registry })).toEqual({
        type: 'about:blank',
        title: 'Internal Server Error',
        status: 500,
        detail: 'An unexpected error occurred.',
        code: 'INTERNAL_ERROR',
      });
    },
  );

  it('lists the failing fields of an invalid request', () => {
    const error = new InvalidRequestException([
      { pointer: '#/age', detail: 'must be a positive integer' },
      { parameter: 'sort', detail: 'unknown field "colour"' },
    ]);

    expect(toProblemDetails(error, { registry })).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'The request is not valid: 2 problems',
      code: 'INVALID_REQUEST',
      errors: [
        { pointer: '#/age', detail: 'must be a positive integer' },
        { parameter: 'sort', detail: 'unknown field "colour"' },
      ],
    });
  });

  it('builds the type URI from the code when asked', () => {
    const problem = toProblemDetails(new OrderNotFoundException(), {
      registry,
      typeFor: (code) => `https://errors.example.com/${code}`,
    });

    expect(problem.type).toBe('https://errors.example.com/ORDER_NOT_FOUND');
  });
});
