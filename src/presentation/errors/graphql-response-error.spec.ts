import { describe, expect, it } from 'vitest';

import { ProblemDetailsError } from './problem-details-error.js';
import { toProblemDetailsErrorFromGraphQL } from './graphql-response-error.js';

describe('toProblemDetailsErrorFromGraphQL', () => {
  it('maps the first error of a GraphQL response, even with data alongside the errors', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      {
        data: { viewer: null },
        errors: [{ message: 'Order not found: 42', path: ['order'], extensions: { code: 'ORDER_NOT_FOUND', status: 404 } }],
      },
      404,
    );

    expect(error).toBeInstanceOf(ProblemDetailsError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'ProblemDetailsError',
      message: 'Order not found: 42',
      type: 'about:blank',
      title: 'Error',
      status: 404,
      detail: 'Order not found: 42',
      instance: undefined,
      code: 'ORDER_NOT_FOUND',
    });
    expect(error.issues).toEqual([]);
    expect(error.fieldErrors).toEqual({});
    expect(error.formErrors).toEqual([]);
  });

  it('passes the server-hidden message of a 500 error through unchanged', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      { errors: [{ message: 'An unexpected error occurred.', extensions: { code: 'INTERNAL_ERROR', status: 500 } }] },
      500,
    );

    expect(error).toMatchObject({
      status: 500,
      detail: 'An unexpected error occurred.',
      code: 'INTERNAL_ERROR',
    });
  });

  it('keeps the additional errors as issues, grouped by field like REST', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      {
        errors: [
          { message: 'The request is not valid', extensions: { code: 'INVALID_REQUEST', status: 400 } },
          { message: 'must be a positive integer', path: ['createOrder', 'age'], extensions: { code: 'INVALID_REQUEST', status: 400 } },
          { message: 'unknown field "colour"', path: ['createOrder', 'filter', 'colour'], extensions: { code: 'INVALID_REQUEST', status: 400 } },
        ],
      },
      400,
    );

    expect(error.code).toBe('INVALID_REQUEST');
    expect(error.detail).toBe('The request is not valid');
    expect(error.issues).toHaveLength(2);
    expect(error.fieldErrors).toEqual({
      'createOrder.age': ['must be a positive integer'],
      'createOrder.filter.colour': ['unknown field "colour"'],
    });
    expect(error.formErrors).toEqual([]);
  });

  it('reads the errors extension of the primary error as issues, before the additional errors', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      {
        errors: [
          {
            message: 'The request is not valid: 1 problem',
            path: ['orders'],
            extensions: {
              code: 'INVALID_REQUEST',
              status: 400,
              errors: [{ parameter: 'pagination.page', detail: '"0" is not a positive integer' }, { parameter: 'x' }, 'x'],
            },
          },
          { message: 'Order not found: 42', path: ['order'] },
        ],
      },
      200,
    );

    expect(error.issues).toEqual([
      { parameter: 'pagination.page', detail: '"0" is not a positive integer' },
      { pointer: '#/order', detail: 'Order not found: 42' },
    ]);
    expect(error.fieldErrors).toEqual({
      'pagination.page': ['"0" is not a positive integer'],
      order: ['Order not found: 42'],
    });
  });

  it('ignores an errors extension that is not a list', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      { errors: [{ message: 'boom', extensions: { code: 'INVALID_REQUEST', status: 400, errors: 'x' } }] },
      400,
    );

    expect(error.issues).toEqual([]);
  });

  it('ignores additional errors without a message', () => {
    const error = toProblemDetailsErrorFromGraphQL(
      {
        errors: [
          { message: 'The request is not valid', extensions: { code: 'INVALID_REQUEST', status: 400 } },
          { path: ['a'] },
          'x',
        ],
      },
      400,
    );

    expect(error.issues).toEqual([]);
  });

  it.each([null, 'Bad Gateway', { message: 'nope' }, { data: null }, { errors: [] }, { errors: 'x' }, { errors: ['x'] }])(
    'describes a body that is not a GraphQL error response as UNKNOWN_ERROR with the response status',
    (body) => {
      expect(toProblemDetailsErrorFromGraphQL(body, 502)).toMatchObject({
        type: 'about:blank',
        status: 502,
        code: 'UNKNOWN_ERROR',
        title: 'Unexpected response',
        detail: 'The server answered with an unexpected response.',
        issues: [],
        fieldErrors: {},
        formErrors: [],
      });
    },
  );

  it('falls back to UNKNOWN_ERROR when the primary error has no string extensions.code', () => {
    expect(toProblemDetailsErrorFromGraphQL({ errors: [{ message: 'boom', extensions: { status: 500 } }] }, 500)).toMatchObject({
      code: 'UNKNOWN_ERROR',
      status: 500,
      title: 'Unexpected response',
      detail: 'The server answered with an unexpected response.',
    });
    expect(toProblemDetailsErrorFromGraphQL({ errors: [{ message: 'boom', extensions: { code: 42 } }] }, 500)).toMatchObject({
      code: 'UNKNOWN_ERROR',
    });
  });

  it.each(['404', 700, 399, 400.5])('falls back to the response status when extensions.status is %s', (status) => {
    const error = toProblemDetailsErrorFromGraphQL(
      { errors: [{ message: 'Order not found: 42', extensions: { code: 'ORDER_NOT_FOUND', status } }] },
      503,
    );

    expect(error.status).toBe(503);
    expect(error.code).toBe('ORDER_NOT_FOUND');
  });

  it('keeps a valid extensions.status at the 400-599 boundary', () => {
    expect(
      toProblemDetailsErrorFromGraphQL(
        { errors: [{ message: 'boom', extensions: { code: 'C', status: 599 } }] },
        500,
      ).status,
    ).toBe(599);
  });
});