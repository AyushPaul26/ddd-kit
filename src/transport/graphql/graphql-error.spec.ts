import { GraphQLError } from 'graphql';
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
});