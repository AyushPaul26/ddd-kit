import type { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { IFilter } from '../../domain/querying/filter/filter.js';

const encode = encodeURIComponent;

const filterValues = ({ field, operator, value }: IFilter): readonly (string | number | boolean | Date)[] => {
  if (value === null) throw new TypeError(`Filter on "${field}": null cannot be written in a query string`);
  if (operator === 'in') {
    if (!Array.isArray(value)) throw new TypeError(`Filter on "${field}": in needs a list of values`);
    if (value.length === 0) {
      throw new TypeError(`Filter on "${field}": an empty list cannot be written in a query string`);
    }
    return value;
  }
  if (Array.isArray(value)) throw new TypeError(`Filter on "${field}": only in takes a list of values`);
  return [value as string | number | boolean | Date];
};

const writeValue = (value: string | number | boolean | Date): string =>
  encode(value instanceof Date ? value.toISOString() : String(value));

/**
 * Writes a `Criteria` as a query string without the leading `?` (ADR-0008):
 * `filter[<field>][<operator>]=<value>` (repeated for each value of `in`), `sort=-createdAt,name`,
 * `page` and `pageSize`. Dates are written as ISO 8601. Throws `TypeError` for a null value or an
 * empty `in` list, which the format cannot express.
 */
export function criteriaToQueryString(criteria: Criteria): string {
  const parts = criteria.filters.flatMap((filter) =>
    filterValues(filter).map((value) => `filter[${encode(filter.field)}][${filter.operator}]=${writeValue(value)}`),
  );
  if (criteria.sorts.length > 0) {
    const sorts = criteria.sorts.map(({ field, direction }) => `${direction === 'desc' ? '-' : ''}${encode(field)}`);
    parts.push(`sort=${sorts.join(',')}`);
  }
  if (criteria.pagination !== null) {
    parts.push(`page=${criteria.pagination.page}`, `pageSize=${criteria.pagination.pageSize}`);
  }
  return parts.join('&');
}
