import { describe, expect, it } from 'vitest';

import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { toCriteria } from './criteria-input.js';

describe('toCriteria', () => {
  it('builds an empty Criteria from empty arguments', () => {
    const criteria = toCriteria({});
    expect(criteria.filters).toEqual([]);
    expect(criteria.sorts).toEqual([]);
    expect(criteria.pagination).toBeNull();
  });

  it('maps filters to the kit IFilter values', () => {
    const criteria = toCriteria({
      filters: [
        { field: 'status', operator: 'eq', value: 'active' },
        { field: 'age', operator: 'gte', value: 18 },
        { field: 'tag', operator: 'in', value: ['a', 'b'] },
      ],
    });
    expect(criteria.filters).toEqual([
      { field: 'status', operator: 'eq', value: 'active' },
      { field: 'age', operator: 'gte', value: 18 },
      { field: 'tag', operator: 'in', value: ['a', 'b'] },
    ]);
    expect(criteria.sorts).toEqual([]);
    expect(criteria.pagination).toBeNull();
  });

  it('maps sorts to the kit ISort values', () => {
    const criteria = toCriteria({
      sorts: [
        { field: 'createdAt', direction: 'desc' },
        { field: 'name', direction: 'asc' },
      ],
    });
    expect(criteria.sorts).toEqual([
      { field: 'createdAt', direction: 'desc' },
      { field: 'name', direction: 'asc' },
    ]);
  });

  it('maps pagination onto the Criteria', () => {
    expect(toCriteria({ pagination: { page: 2, pageSize: 5 } }).pagination).toEqual({ page: 2, pageSize: 5 });
  });

  it('rejects an unknown filter operator', () => {
    let caught: unknown;
    try {
      toCriteria({
        filters: [
          { field: 'status', operator: 'eq', value: 'active' },
          { field: 'age', operator: 'like', value: 18 },
        ],
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    const exception = caught as InvalidRequestException;
    expect(exception.message).toBe('The request is not valid: 1 problem');
    expect(exception.issues).toEqual([
      { parameter: 'filters[1].operator', detail: 'unknown operator "like"' },
    ]);
  });

  it('rejects in without a list of values', () => {
    let caught: unknown;
    try {
      toCriteria({ filters: [{ field: 'tag', operator: 'in', value: 'a' }] });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'filters[0].value', detail: 'in needs a list of values' },
    ]);
  });

  it('rejects a list of values outside in', () => {
    let caught: unknown;
    try {
      toCriteria({ filters: [{ field: 'status', operator: 'eq', value: ['active'] }] });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'filters[0].value', detail: 'only in takes a list of values' },
    ]);
  });

  it('rejects an unknown sort direction', () => {
    let caught: unknown;
    try {
      toCriteria({ sorts: [{ field: 'name', direction: 'sideways' }] });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'sorts[0].direction', detail: 'unknown direction "sideways"' },
    ]);
  });

  it('prefixes pagination issues with the argument they came from', () => {
    let caught: unknown;
    try {
      toCriteria({ pagination: { page: 2 } });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'pagination.pageSize', detail: 'required with page' },
    ]);
  });

  it('collects every wrong argument in one exception', () => {
    let caught: unknown;
    try {
      toCriteria({
        filters: [{ field: 'status', operator: 'like', value: 'active' }],
        sorts: [{ field: 'name', direction: 'up' }],
        pagination: { page: 0, pageSize: 2 },
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    const exception = caught as InvalidRequestException;
    expect(exception.message).toBe('The request is not valid: 3 problems');
    expect(exception.issues).toEqual([
      { parameter: 'filters[0].operator', detail: 'unknown operator "like"' },
      { parameter: 'sorts[0].direction', detail: 'unknown direction "up"' },
      { parameter: 'pagination.page', detail: '"0" is not a positive integer' },
    ]);
  });

  it('treats null arguments as not given', () => {
    const criteria = toCriteria({ filters: null, sorts: null, pagination: null });
    expect(criteria.filters).toEqual([]);
    expect(criteria.sorts).toEqual([]);
    expect(criteria.pagination).toBeNull();
  });

  it('maps null pagination fields through the toPagination rules', () => {
    expect(toCriteria({ pagination: { page: null, pageSize: 10 } }).pagination).toEqual({ page: 1, pageSize: 10 });
  });

  it('rejects pagination with page given and pageSize null', () => {
    let caught: unknown;
    try {
      toCriteria({ pagination: { page: 2, pageSize: null } });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'pagination.pageSize', detail: 'required with page' },
    ]);
  });
});