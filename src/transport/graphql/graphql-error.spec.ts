import { buildSchema, graphql, GraphQLError } from 'graphql';
import { describe, expect, it } from 'vitest';

import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { InvalidFilterFieldException } from '../../domain/querying/filter-field-registry/invalid-filter-field.exception.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';
import { ErrorStatusRegistry } from '../errors/error-status-registry.js';
import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { toGraphQLError } from './graphql-error.js';

class OrderNotFoundException extends ApplicationException<typeof OrderNotFoundException.CODE> {
  static readonly CODE = 'ORDER_NOT_FOUND';

  constructor() {
    super(OrderNotFoundException.CODE, 'Order not found: 42');
  }
}

describe('toGraphQLError', () => {
  it('maps a version conflict to its code and the registry status 409', () => {
    const error = toGraphQLError(new VersionConflictException('order-42', 3, 5), new ErrorStatusRegistry());
    expect(error).toBeInstanceOf(GraphQLError);
    expect(error.message).toBe('Version conflict on order-42: stored version is 3, the aggregate has 5');
    expect(error.extensions).toEqual({ code: 'VERSION_CONFLICT', status: 409 });
  });

  it('maps a kit exception registered as 400', () => {
    const error = toGraphQLError(new InvalidFilterFieldException('unknown field "x"'), new ErrorStatusRegistry());
    expect(error.message).toBe('Invalid filter field: unknown field "x"');
    expect(error.extensions).toEqual({ code: 'INVALID_FILTER_FIELD', status: 400 });
  });

  it('takes the status from the registry when the context overrides a kit code', () => {
    const registry = new ErrorStatusRegistry({ [InvalidFilterFieldException.CODE]: 422 });
    const error = toGraphQLError(new InvalidFilterFieldException('unknown field "x"'), registry);
    expect(error.extensions).toEqual({ code: 'INVALID_FILTER_FIELD', status: 422 });
  });

  it('maps a context code the registry knows', () => {
    const registry = new ErrorStatusRegistry();
    registry.register('ORDER_NOT_FOUND', 404);
    const error = toGraphQLError(new OrderNotFoundException(), registry);
    expect(error.message).toBe('Order not found: 42');
    expect(error.extensions).toEqual({ code: 'ORDER_NOT_FOUND', status: 404 });
  });

  it('hides the message of a kit exception whose code the registry does not know', () => {
    const error = toGraphQLError(new OrderNotFoundException(), new ErrorStatusRegistry());
    expect(error.message).toBe('An unexpected error occurred.');
    expect(error.extensions).toEqual({ code: 'ORDER_NOT_FOUND', status: 500 });
  });

  it('sends the issues of an invalid request as the errors extension', () => {
    const issues = [
      { parameter: 'filters[0].operator', detail: 'unknown operator "like"' },
      { parameter: 'pagination.pageSize', detail: 'required with page' },
    ];
    const error = toGraphQLError(new InvalidRequestException(issues), new ErrorStatusRegistry());
    expect(error.message).toBe('The request is not valid: 2 problems');
    expect(error.extensions).toEqual({ code: 'INVALID_REQUEST', status: 400, errors: issues });
  });

  it('hides the issues with the message when the context maps an invalid request to 500 or more', () => {
    const registry = new ErrorStatusRegistry({ [InvalidRequestException.CODE]: 500 });
    const error = toGraphQLError(new InvalidRequestException([{ parameter: 'page', detail: 'required' }]), registry);
    expect(error.message).toBe('An unexpected error occurred.');
    expect(error.extensions).toEqual({ code: 'INVALID_REQUEST', status: 500 });
  });

  it('maps anything that is not a kit exception to INTERNAL_ERROR and 500', () => {
    for (const thrown of [new Error('boom'), 'boom', null, {}]) {
      const error = toGraphQLError(thrown, new ErrorStatusRegistry());
      expect(error).toBeInstanceOf(GraphQLError);
      expect(error.message).toBe('An unexpected error occurred.');
      expect(error.extensions).toEqual({ code: 'INTERNAL_ERROR', status: 500 });
    }
  });

  it('keeps the original error as cause for server logs without serializing anything of it', () => {
    const thrown = Object.assign(new Error('secret message'), {
      code: 'SECRET_CODE',
      extensions: { code: 'SECRET_CODE', host: 'secret-host' },
    });
    const error = toGraphQLError(thrown, new ErrorStatusRegistry());
    expect(error.cause).toBe(thrown);
    expect(Object.getOwnPropertyDescriptor(error, 'cause')?.enumerable).toBe(false);
    // GraphQL Yoga and Envelop mask errors that have a foreign originalError, even below 500.
    expect(error.originalError).toBeUndefined();
    const body = { message: 'An unexpected error occurred.', extensions: { code: 'INTERNAL_ERROR', status: 500 } };
    expect(error.toJSON()).toEqual(body);
    expect(JSON.stringify(error)).toBe(JSON.stringify(body));
  });

  it('keeps a thrown value that is not an Error as cause', () => {
    for (const thrown of ['boom', null, undefined, {}]) {
      expect(toGraphQLError(thrown, new ErrorStatusRegistry()).cause).toBe(thrown);
    }
  });
});

/** The error a server hook such as `formatError` receives: graphql-js already wrapped what the resolver threw. */
async function errorOf(source: string, thrown?: unknown, variableValues?: Record<string, unknown>): Promise<GraphQLError> {
  const result = await graphql({
    schema: buildSchema('type Query { order(id: Int): String }'),
    source,
    rootValue: {
      order: () => {
        throw thrown;
      },
    },
    ...(variableValues && { variableValues }),
  });
  const error = result.errors?.[0];
  if (error === undefined) throw new Error('The query was expected to fail');
  return error;
}

describe('toGraphQLError with an error already wrapped by graphql-js', () => {
  const at = { path: ['order'], locations: [{ line: 1, column: 3 }] };

  it('maps the kit exception the resolver threw and keeps its path and locations', async () => {
    const issues = [{ parameter: 'id', detail: 'required' }];
    const wrapped = await errorOf('{ order }', new InvalidRequestException(issues));
    expect(toGraphQLError(wrapped, new ErrorStatusRegistry()).toJSON()).toEqual({
      message: 'The request is not valid: 1 problem',
      extensions: { code: 'INVALID_REQUEST', status: 400, errors: issues },
      ...at,
    });
  });

  it('hides the message of a wrapped kit exception whose code the registry does not know', async () => {
    const wrapped = await errorOf('{ order }', new OrderNotFoundException());
    expect(toGraphQLError(wrapped, new ErrorStatusRegistry()).toJSON()).toEqual({
      message: 'An unexpected error occurred.',
      extensions: { code: 'ORDER_NOT_FOUND', status: 500 },
      ...at,
    });
  });

  it('hides the message and the extensions of any other wrapped error', async () => {
    const thrown = Object.assign(new Error('secret'), { extensions: { host: 'secret' } });
    const error = toGraphQLError(await errorOf('{ order }', thrown), new ErrorStatusRegistry());
    expect(error.toJSON()).toEqual({
      message: 'An unexpected error occurred.',
      extensions: { code: 'INTERNAL_ERROR', status: 500 },
      ...at,
    });
    expect(error.originalError).toBeUndefined();
  });

  it('keeps the error the resolver threw as cause, not the graphql-js wrapper, and serializes nothing of it', async () => {
    const thrown = Object.assign(new Error('secret'), { extensions: { host: 'secret' } });
    const error = toGraphQLError(await errorOf('{ order }', thrown), new ErrorStatusRegistry());
    expect(error.cause).toBe(thrown);
    expect(error.originalError).toBeUndefined();
    const body = {
      message: 'An unexpected error occurred.',
      locations: at.locations,
      path: at.path,
      extensions: { code: 'INTERNAL_ERROR', status: 500 },
    };
    expect(error.toJSON()).toEqual(body);
    expect(JSON.stringify(error)).toBe(JSON.stringify(body));
  });

  it('keeps the syntax, validation and variable errors graphql-js raised itself', async () => {
    const errors = [
      await errorOf('{'),
      await errorOf('{ missing }'),
      await errorOf('query ($id: Int) { order(id: $id) }', undefined, { id: 'x' }),
    ];
    for (const error of errors) expect(toGraphQLError(error, new ErrorStatusRegistry())).toBe(error);
  });

  it('keeps an error that was already mapped, also when a resolver threw it', async () => {
    const mapped = toGraphQLError(new InvalidFilterFieldException('unknown field "x"'), new ErrorStatusRegistry());
    expect(toGraphQLError(mapped, new ErrorStatusRegistry())).toBe(mapped);

    const wrapped = await errorOf('{ order }', mapped);
    expect(toGraphQLError(wrapped, new ErrorStatusRegistry()).toJSON()).toEqual({ ...mapped.toJSON(), ...at });
  });

  it('returns an already mapped error as is, with its cause', () => {
    const thrown = new InvalidFilterFieldException('unknown field "x"');
    const mapped = toGraphQLError(thrown, new ErrorStatusRegistry());
    expect(toGraphQLError(mapped, new ErrorStatusRegistry())).toBe(mapped);
    expect(mapped.cause).toBe(thrown);
  });
});
