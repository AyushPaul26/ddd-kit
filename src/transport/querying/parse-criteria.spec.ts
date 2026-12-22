import { describe, expect, it } from 'vitest';

import { FilterFieldRegistry } from '../../domain/querying/filter-field-registry/filter-field-registry.js';
import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { parseCriteria, type IParseCriteriaOptions } from './parse-criteria.js';

const fields = new FilterFieldRegistry({
  name: ['eq', 'contains'],
  status: ['eq', 'in'],
  total: ['gte', 'lte', 'in'],
  paid: ['eq'],
  createdAt: ['lt', 'gte'],
});

const options: IParseCriteriaOptions = {
  fields,
  fieldTypes: { total: 'number', paid: 'boolean', createdAt: 'date' },
};

function issuesOf(query: string, overrides: Partial<IParseCriteriaOptions> = {}) {
  try {
    parseCriteria(query, { ...options, ...overrides });
  } catch (error) {
    expect(error).toBeInstanceOf(InvalidRequestException);
    return (error as InvalidRequestException).issues;
  }
  throw new Error('expected parseCriteria to throw');
}

describe('parseCriteria', () => {
  it('returns an empty criteria for an empty query', () => {
    const criteria = parseCriteria('', options);

    expect(criteria.filters).toEqual([]);
    expect(criteria.sorts).toEqual([]);
    expect(criteria.pagination).toBeNull();
  });

  it('reads filters, sorts and pagination, with or without a leading ?', () => {
    for (const query of [
      '?filter[name][contains]=ana&sort=-createdAt,name&page=2&pageSize=20',
      'filter%5Bname%5D%5Bcontains%5D=ana&sort=-createdAt%2Cname&page=2&pageSize=20',
    ]) {
      const criteria = parseCriteria(query, options);

      expect(criteria.filters).toEqual([{ field: 'name', operator: 'contains', value: 'ana' }]);
      expect(criteria.sorts).toEqual([
        { field: 'createdAt', direction: 'desc' },
        { field: 'name', direction: 'asc' },
      ]);
      expect(criteria.pagination).toEqual({ page: 2, pageSize: 20 });
    }
  });

  it('accepts URLSearchParams and ignores parameters that are not part of a criteria', () => {
    const criteria = parseCriteria(new URLSearchParams('filter[status][eq]=open&expand=lines'), options);

    expect(criteria.filters).toEqual([{ field: 'status', operator: 'eq', value: 'open' }]);
  });

  it('collects the repeated values of an in filter, converted to the field type', () => {
    expect(parseCriteria('filter[status][in]=open&filter[status][in]=paid', options).filters).toEqual([
      { field: 'status', operator: 'in', value: ['open', 'paid'] },
    ]);
    expect(parseCriteria('filter[total][in]=1&filter[total][in]=2.5', options).filters).toEqual([
      { field: 'total', operator: 'in', value: [1, 2.5] },
    ]);
  });

  it('converts numbers, booleans and dates', () => {
    const criteria = parseCriteria(
      'filter[total][gte]=10.5&filter[paid][eq]=false&filter[createdAt][lt]=2026-01-02T03:04:05.000Z',
      options,
    );

    expect(criteria.filters).toEqual([
      { field: 'total', operator: 'gte', value: 10.5 },
      { field: 'paid', operator: 'eq', value: false },
      { field: 'createdAt', operator: 'lt', value: new Date('2026-01-02T03:04:05.000Z') },
    ]);
  });

  it('applies the default page size, and page 1 when only the size is given', () => {
    expect(parseCriteria('', { ...options, defaultPageSize: 25 }).pagination).toEqual({ page: 1, pageSize: 25 });
    expect(parseCriteria('page=3', { ...options, defaultPageSize: 25 }).pagination).toEqual({ page: 3, pageSize: 25 });
    expect(parseCriteria('pageSize=5', options).pagination).toEqual({ page: 1, pageSize: 5 });
  });

  it('rejects unknown fields and disallowed operators through the FilterFieldRegistry', () => {
    expect(issuesOf('filter[colour][eq]=red&filter[name][gte]=a&sort=colour')).toEqual([
      { parameter: 'filter[colour][eq]', detail: 'Invalid filter field: unknown field "colour"' },
      { parameter: 'filter[name][gte]', detail: 'Invalid filter field: operator "gte" is not allowed on "name"' },
      { parameter: 'sort', detail: 'Invalid filter field: unknown field "colour"' },
    ]);
  });

  it('rejects malformed filters and unknown operators', () => {
    expect(issuesOf('filter[name]=ana&filter[name][like]=ana')).toEqual([
      { parameter: 'filter[name]', detail: 'expected filter[<field>][<operator>]' },
      { parameter: 'filter[name][like]', detail: 'unknown operator "like"' },
    ]);
  });

  it('rejects values that do not match the field type', () => {
    expect(issuesOf('filter[total][gte]=ten&filter[paid][eq]=yes&filter[createdAt][lt]=soon&filter[total][lte]=')).toEqual([
      { parameter: 'filter[total][gte]', detail: '"ten" is not a number' },
      { parameter: 'filter[paid][eq]', detail: '"yes" is not true or false' },
      { parameter: 'filter[createdAt][lt]', detail: '"soon" is not a date' },
      { parameter: 'filter[total][lte]', detail: '"" is not a number' },
    ]);
  });

  it('rejects a repeated filter that is not in, and an in filter on a boolean or date field', () => {
    const fieldsWithIn = new FilterFieldRegistry({ name: ['eq'], paid: ['in'] });

    expect(issuesOf('filter[name][eq]=a&filter[name][eq]=b&filter[paid][in]=true', { fields: fieldsWithIn })).toEqual([
      { parameter: 'filter[name][eq]', detail: 'given more than once' },
      { parameter: 'filter[paid][in]', detail: 'in only accepts string or number fields' },
    ]);
  });

  it('rejects malformed sorts and pagination', () => {
    expect(issuesOf('sort=name,,-&sort=name&page=0&pageSize=x')).toEqual([
      { parameter: 'sort', detail: 'given more than once' },
      { parameter: 'page', detail: '"0" is not a positive integer' },
      { parameter: 'pageSize', detail: '"x" is not a positive integer' },
    ]);
    expect(issuesOf('sort=name,,-')).toEqual([{ parameter: 'sort', detail: 'empty field in "name,,-"' }]);
  });

  it('requires a page size when a page is given and there is no default', () => {
    expect(issuesOf('page=2')).toEqual([{ parameter: 'pageSize', detail: 'required with page' }]);
  });

  it('caps the page size', () => {
    expect(issuesOf('pageSize=500', { maxPageSize: 100 })).toEqual([
      { parameter: 'pageSize', detail: 'must be at most 100' },
    ]);
  });

  it.each([
    ['a digit string that overflows to Infinity', '9'.repeat(309)],
    ['the first unsafe integer', '9007199254740992'],
  ])('rejects %s as page or pageSize', (_case, huge) => {
    const limits = { defaultPageSize: 20, maxPageSize: 100 };

    expect(issuesOf(`pageSize=${huge}`, limits)).toEqual([{ parameter: 'pageSize', detail: 'too large' }]);
    expect(issuesOf(`page=${huge}&pageSize=10`, limits)).toEqual([{ parameter: 'page', detail: 'too large' }]);
  });

  it('accepts the largest safe integer as page', () => {
    expect(parseCriteria('page=9007199254740991&pageSize=10', options).pagination).toEqual({
      page: Number.MAX_SAFE_INTEGER,
      pageSize: 10,
    });
  });
});
