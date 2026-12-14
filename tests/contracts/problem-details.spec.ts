import { describe, expect, it } from 'vitest';

import { InvalidUuidException } from '../../src/domain/index.js';
import { toProblemDetailsError } from '../../src/presentation/index.js';
import { ErrorStatusRegistry, InvalidRequestException, toProblemDetails } from '../../src/transport/index.js';

// transport writes problem details and presentation reads them; they cannot import each other,
// so this contract test keeps both sides of ADR-0005 in step, through JSON as over HTTP.
describe('Problem Details contract', () => {
  const registry = new ErrorStatusRegistry();
  const overHttp = (error: unknown) => {
    const problem = toProblemDetails(error, { registry, instance: '/orders' });
    return toProblemDetailsError(JSON.parse(JSON.stringify(problem)), problem.status);
  };

  it('reads back the status, code and detail of an exception', () => {
    expect(overHttp(new InvalidUuidException('value is not a well-formed UUID'))).toMatchObject({
      status: 400,
      code: InvalidUuidException.CODE,
      detail: 'Invalid UUID: value is not a well-formed UUID',
      instance: '/orders',
    });
  });

  it('reads back the failing fields of an invalid request', () => {
    const error = overHttp(
      new InvalidRequestException([
        { pointer: '#/lines/0/sku', detail: 'required' },
        { parameter: 'pageSize', detail: 'must be at most 100' },
        { pointer: '#', detail: 'must be an object' },
      ]),
    );

    expect(error.code).toBe(InvalidRequestException.CODE);
    expect(error.fieldErrors).toEqual({ 'lines.0.sku': ['required'], pageSize: ['must be at most 100'] });
    expect(error.formErrors).toEqual(['must be an object']);
  });
});
