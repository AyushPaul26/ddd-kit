import { describe, expect, it } from 'vitest';

import { Criteria } from '../../domain/querying/criteria/criteria.js';
import { criteriaToQueryString } from './criteria-to-query-string.js';

describe('criteriaToQueryString', () => {
  it('writes nothing for an empty criteria', () => {
    expect(criteriaToQueryString(new Criteria())).toBe('');
  });

  it('writes filters, sorts and pagination with bracket notation', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'name', operator: 'contains', value: 'ana' })
      .addSort({ field: 'createdAt', direction: 'desc' })
      .addSort({ field: 'name', direction: 'asc' })
      .paginate({ page: 2, pageSize: 20 });

    expect(criteriaToQueryString(criteria)).toBe('filter[name][contains]=ana&sort=-createdAt,name&page=2&pageSize=20');
  });

  it('repeats the key for each value of an in filter', () => {
    const criteria = new Criteria().addFilter({ field: 'status', operator: 'in', value: ['open', 'paid'] });

    expect(criteriaToQueryString(criteria)).toBe('filter[status][in]=open&filter[status][in]=paid');
  });

  it('writes numbers, booleans and dates as text', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'total', operator: 'gte', value: 10.5 })
      .addFilter({ field: 'paid', operator: 'eq', value: false })
      .addFilter({ field: 'createdAt', operator: 'lt', value: new Date('2026-01-02T03:04:05.000Z') });

    expect(criteriaToQueryString(criteria)).toBe(
      'filter[total][gte]=10.5&filter[paid][eq]=false&filter[createdAt][lt]=2026-01-02T03%3A04%3A05.000Z',
    );
  });

  it('percent-encodes field names and values', () => {
    const criteria = new Criteria().addFilter({ field: 'note', operator: 'eq', value: 'a&b = c,d' });

    expect(criteriaToQueryString(criteria)).toBe('filter[note][eq]=a%26b%20%3D%20c%2Cd');
  });

  it('refuses a null value, which the query string cannot express', () => {
    const criteria = new Criteria().addFilter({ field: 'deletedAt', operator: 'eq', value: null });

    expect(() => criteriaToQueryString(criteria)).toThrow(TypeError);
  });

  it('refuses an empty in list instead of dropping the filter', () => {
    const criteria = new Criteria().addFilter({ field: 'status', operator: 'in', value: [] });

    expect(() => criteriaToQueryString(criteria)).toThrow(
      new TypeError('Filter on "status": an empty list cannot be written in a query string'),
    );
  });
});
