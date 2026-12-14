import { describe, expect, it } from 'vitest';

import { ProblemDetailsError, toProblemDetailsError } from './problem-details-error.js';

describe('toProblemDetailsError', () => {
  it('reads an RFC 9457 body with its code', () => {
    const error = toProblemDetailsError(
      {
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: 'Order not found: 42',
        instance: '/orders/42',
        code: 'ORDER_NOT_FOUND',
      },
      404,
    );

    expect(error).toBeInstanceOf(ProblemDetailsError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'ProblemDetailsError',
      message: 'Order not found: 42',
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'Order not found: 42',
      instance: '/orders/42',
      code: 'ORDER_NOT_FOUND',
      fieldErrors: {},
      formErrors: [],
    });
  });

  it('groups the errors of an invalid request by field, for forms', () => {
    const error = toProblemDetailsError(
      {
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: 'The request is not valid: 5 problems',
        code: 'INVALID_REQUEST',
        errors: [
          { pointer: '#/age', detail: 'must be a positive integer' },
          { pointer: '#/age', detail: 'must be below 150' },
          { pointer: '#/items/0/sku', detail: 'required' },
          { pointer: '#/a~1b%20c', detail: 'escaped' },
          { pointer: '#', detail: 'must be an object' },
          { parameter: 'sort', detail: 'unknown field "colour"' },
        ],
      },
      400,
    );

    expect(error.fieldErrors).toEqual({
      age: ['must be a positive integer', 'must be below 150'],
      'items.0.sku': ['required'],
      'a/b c': ['escaped'],
      sort: ['unknown field "colour"'],
    });
    expect(error.formErrors).toEqual(['must be an object']);
    expect(error.issues).toHaveLength(6);
  });

  it.each([null, 'Bad Gateway', { message: 'nope' }, { status: 'x', code: 1 }])(
    'describes a body that is not problem details as UNKNOWN_ERROR with the response status',
    (body) => {
      expect(toProblemDetailsError(body, 502)).toMatchObject({
        type: 'about:blank',
        status: 502,
        code: 'UNKNOWN_ERROR',
        title: 'Unexpected response',
        detail: 'The server answered with an unexpected response.',
        fieldErrors: {},
        formErrors: [],
      });
    },
  );

  it('ignores malformed entries in errors', () => {
    const error = toProblemDetailsError(
      { status: 400, code: 'INVALID_REQUEST', errors: [{ pointer: '#/a' }, 'x', { detail: 'no target' }] },
      400,
    );

    expect(error.fieldErrors).toEqual({});
    expect(error.formErrors).toEqual(['no target']);
  });
});
