import type { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { IFilter } from '../../domain/querying/filter/filter.js';
import { PaginatedResult } from '../../domain/querying/paginated-result.js';
import type { ISort } from '../../domain/querying/sort/sort.js';

/** Reads `field` from an item. The default follows dotted paths such as `author.name`. */
export type FieldReader<T> = (item: T, field: string) => unknown;

const readDottedPath = (item: unknown, field: string): unknown =>
  field
    .split('.')
    .reduce<unknown>(
      (value, key) => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined),
      item,
    );

/** Dates compare by their time; every other value compares as it is. */
const normalize = (value: unknown): unknown => (value instanceof Date ? value.getTime() : value);

type Ordered = number | string;

const isOrdered = (value: unknown): value is Ordered => typeof value === 'number' || typeof value === 'string';

/** Orders two values of the same type; values of different types, or not ordered, give undefined. */
const compareOrdered = (a: unknown, b: unknown): number | undefined => {
  if (!isOrdered(a) || !isOrdered(b) || typeof a !== typeof b) return undefined;
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

const matches = (actual: unknown, { operator, value }: IFilter): boolean => {
  const left = normalize(actual);
  const right = normalize(value);
  switch (operator) {
    case 'eq':
      return Object.is(left, right) || (left === undefined && right === null);
    case 'neq':
      return !(Object.is(left, right) || (left === undefined && right === null));
    case 'in':
      return Array.isArray(value) && value.some((candidate) => Object.is(left, normalize(candidate)));
    case 'contains':
      return typeof left === 'string' && typeof right === 'string' && left.includes(right);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const order = compareOrdered(left, right);
      if (order === undefined) return false;
      if (operator === 'gt') return order > 0;
      if (operator === 'gte') return order >= 0;
      return operator === 'lt' ? order < 0 : order <= 0;
    }
  }
};

/** Missing and null values go last in both directions. */
const compareForSort = (a: unknown, b: unknown, { direction }: ISort): number => {
  const left = normalize(a);
  const right = normalize(b);
  const leftMissing = left === null || left === undefined;
  const rightMissing = right === null || right === undefined;
  if (leftMissing || rightMissing) return Number(leftMissing) - Number(rightMissing);
  const order = compareOrdered(left, right) ?? compareOrdered(String(left), String(right)) ?? 0;
  return direction === 'asc' ? order : -order;
};

/**
 * Applies a `Criteria` to an array, as a database would: every filter must match (AND), then the sorts
 * in order, then the pagination. `contains` is case-sensitive and only matches strings. Values of
 * different types never match. Without pagination, every match is returned as page 1.
 * The input array is neither reordered nor changed.
 */
export function applyCriteria<T>(
  items: readonly T[],
  criteria: Criteria,
  readField: FieldReader<T> = readDottedPath,
): PaginatedResult<T> {
  const matching = items.filter((item) => criteria.filters.every((filter) => matches(readField(item, filter.field), filter)));
  const sorted = [...matching].sort((a, b) => {
    for (const sort of criteria.sorts) {
      const order = compareForSort(readField(a, sort.field), readField(b, sort.field), sort);
      if (order !== 0) return order;
    }
    return 0;
  });
  if (criteria.pagination === null) return new PaginatedResult(sorted, sorted.length, 1, sorted.length);
  const { page, pageSize } = criteria.pagination;
  const start = (page - 1) * pageSize;
  return new PaginatedResult(sorted.slice(start, start + pageSize), sorted.length, page, pageSize);
}
