import { describe, expect, it } from 'vitest';

import { Criteria, FilterFieldRegistry } from '../../src/domain/index.js';
import { criteriaToQueryString } from '../../src/presentation/index.js';
import { parseCriteria } from '../../src/transport/index.js';

// presentation writes the query string and transport reads it; they cannot import each other,
// so this contract test keeps both sides of ADR-0008 in step.
describe('Criteria query string contract', () => {
  it('reads back exactly what presentation writes', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'name', operator: 'contains', value: 'a&b = c,d' })
      .addFilter({ field: 'status', operator: 'in', value: ['open', 'paid'] })
      .addFilter({ field: 'total', operator: 'gte', value: 10.5 })
      .addFilter({ field: 'total', operator: 'in', value: [1, 2] })
      .addFilter({ field: 'paid', operator: 'eq', value: true })
      .addFilter({ field: 'createdAt', operator: 'lt', value: new Date('2026-01-02T03:04:05.000Z') })
      .addSort({ field: 'createdAt', direction: 'desc' })
      .addSort({ field: 'name', direction: 'asc' })
      .paginate({ page: 3, pageSize: 50 });

    const parsed = parseCriteria(criteriaToQueryString(criteria), {
      fields: new FilterFieldRegistry({
        name: ['contains'],
        status: ['in'],
        total: ['gte', 'in'],
        paid: ['eq'],
        createdAt: ['lt'],
      }),
      fieldTypes: { total: 'number', paid: 'boolean', createdAt: 'date' },
    });

    expect(parsed).toEqual(criteria);
  });
});
