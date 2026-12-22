import { describe, expect, it } from 'vitest';

import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { toCriteria, type IGraphQLCriteriaInput } from './criteria-input.js';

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

  it('applies the default page size, also without a pagination argument', () => {
    expect(toCriteria({}, { defaultPageSize: 25 }).pagination).toEqual({ page: 1, pageSize: 25 });
    expect(toCriteria({ pagination: { page: 3 } }, { defaultPageSize: 25 }).pagination).toEqual({ page: 3, pageSize: 25 });
  });

  it('caps the page size', () => {
    let caught: unknown;
    try {
      toCriteria({ pagination: { pageSize: 2147483647 } }, { maxPageSize: 100 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'pagination.pageSize', detail: 'must be at most 100' },
    ]);
  });

  describe('input the types exclude but the wire can carry', () => {
    const issuesOf = (input: unknown): unknown => {
      let caught: unknown;
      try {
        toCriteria(input as IGraphQLCriteriaInput);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(InvalidRequestException);
      return (caught as InvalidRequestException).issues;
    };

    it.each(['neq', 'in'])('rejects a %s filter without a value', (operator) => {
      expect(issuesOf({ filters: [{ field: 'status', operator }] })).toEqual([
        { parameter: 'filters[0].value', detail: 'required' },
      ]);
    });

    it('rejects an object as a value', () => {
      expect(issuesOf({ filters: [{ field: 'status', operator: 'eq', value: { $ne: null } }] })).toEqual([
        { parameter: 'filters[0].value', detail: 'must be a string, number, boolean, date or null' },
      ]);
    });

    it.each([{ value: [null, 'a'] }, { value: ['a', { $ne: null }] }, { value: [true] }, { value: [['a']] }])(
      'rejects in with $value',
      ({ value }) => {
        expect(issuesOf({ filters: [{ field: 'tag', operator: 'in', value }] })).toEqual([
          { parameter: 'filters[0].value', detail: 'in only takes strings and numbers' },
        ]);
      },
    );

    it('rejects null items in the lists, along with the other wrong arguments', () => {
      expect(issuesOf({ filters: [null, { field: 'age', operator: 'like', value: 18 }], sorts: [null] })).toEqual([
        { parameter: 'filters[0]', detail: 'must not be null' },
        { parameter: 'filters[1].operator', detail: 'unknown operator "like"' },
        { parameter: 'sorts[0]', detail: 'must not be null' },
      ]);
    });

    it.each([null, '', 0, false, new Date(0)])('keeps the valid value %j', (value) => {
      const filter = { field: 'status', operator: 'neq', value };
      expect(toCriteria({ filters: [filter] }).filters).toEqual([filter]);
    });

    it('keeps an empty list and a list of strings and numbers with in', () => {
      const filters = [
        { field: 'tag', operator: 'in', value: [] },
        { field: 'tag', operator: 'in', value: ['a', 1] },
      ];
      expect(toCriteria({ filters }).filters).toEqual(filters);
    });
  });
});
