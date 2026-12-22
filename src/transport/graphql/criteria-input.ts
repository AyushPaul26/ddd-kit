import { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { IFilter } from '../../domain/querying/filter/filter.js';
import { FILTER_OPERATOR, type FilterOperator } from '../../domain/querying/filter/filter-operator.constants.js';
import type { FilterValue } from '../../domain/querying/filter/filter-value.js';
import type { IPagination } from '../../domain/querying/pagination/pagination.js';
import { SORT_DIRECTION, type SortDirection } from '../../domain/querying/sort/sort-direction.constants.js';
import type { ISort } from '../../domain/querying/sort/sort.js';
import { InvalidRequestException, type IRequestIssue } from '../errors/invalid-request.exception.js';
import { toPagination, type GraphQLPaginationOptions, type IGraphQLPaginationInput } from './pagination-input.js';

/** A filter argument of a GraphQL query: the typed shape of the `filter[<field>][<operator>]` parameters of ADR-0008. */
export interface IGraphQLFilterInput {
  readonly field: string;
  /** One of `FILTER_OPERATOR`. Checked at runtime, because arguments arrive from the wire. */
  readonly operator: string;
  /** Checked at runtime, because a JSON-like scalar can carry anything. An explicit `null` is a value; leaving it out is not. */
  readonly value: FilterValue;
}

/** A sort argument of a GraphQL query. */
export interface IGraphQLSortInput {
  readonly field: string;
  /** One of `SORT_DIRECTION`. Checked at runtime, because arguments arrive from the wire. */
  readonly direction: string;
}

/** The arguments a GraphQL query takes to describe a query: filters, sorts and pagination. An explicit `null` counts as not given. */
export interface IGraphQLCriteriaInput {
  readonly filters?: readonly IGraphQLFilterInput[] | null | undefined;
  readonly sorts?: readonly IGraphQLSortInput[] | null | undefined;
  readonly pagination?: IGraphQLPaginationInput | null | undefined;
}

const isListItem = (value: unknown): boolean => typeof value === 'string' || typeof value === 'number';

const isSingleValue = (value: unknown): boolean =>
  value === null || isListItem(value) || typeof value === 'boolean' || value instanceof Date;

/** What is wrong with the value of a filter, or `undefined` when its operator can take it. */
const valueIssue = (operator: string, value: unknown): string | undefined => {
  if (value === undefined) return 'required';
  if (operator === 'in') {
    if (!Array.isArray(value)) return 'in needs a list of values';
    return value.every(isListItem) ? undefined : 'in only takes strings and numbers';
  }
  if (Array.isArray(value)) return 'only in takes a list of values';
  return isSingleValue(value) ? undefined : 'must be a string, number, boolean, date or null';
};

/**
 * Builds a `Criteria` from the arguments of a GraphQL query. Filters carry the typed shape of the
 * `filter[<field>][<operator>]=<value>` parameters `parseCriteria` reads; operators and directions are
 * checked against the kit's closed sets, values against `FilterValue`, and pagination follows the
 * `parseCriteria` rules for `page` and `pageSize`, with its optional `defaultPageSize` and
 * `maxPageSize`. Throws `InvalidRequestException` with one issue per wrong argument. Which fields a
 * context allows stays the `FilterFieldRegistry` rule, but unlike `parseCriteria` this function does
 * not check fields: the caller must run the result through `FilterFieldRegistry.assertAllowed`.
 */
export function toCriteria(input: IGraphQLCriteriaInput, options: GraphQLPaginationOptions = {}): Criteria {
  const issues: IRequestIssue[] = [];
  // The wire can carry null items where the schema makes them nullable.
  const filterItems: readonly (IGraphQLFilterInput | null)[] = input.filters ?? [];
  const sortItems: readonly (IGraphQLSortInput | null)[] = input.sorts ?? [];
  const filters = filterItems.flatMap((filter, index) => {
    const parameter = `filters[${index}]`;
    if (filter === null) {
      issues.push({ parameter, detail: 'must not be null' });
      return [];
    }
    if (!(FILTER_OPERATOR as readonly string[]).includes(filter.operator)) {
      issues.push({ parameter: `${parameter}.operator`, detail: `unknown operator "${filter.operator}"` });
      return [];
    }
    const detail = valueIssue(filter.operator, filter.value);
    if (detail !== undefined) {
      issues.push({ parameter: `${parameter}.value`, detail });
      return [];
    }
    const typed: IFilter = { field: filter.field, operator: filter.operator as FilterOperator, value: filter.value };
    return [typed];
  });
  const sorts = sortItems.flatMap((sort, index) => {
    if (sort === null) {
      issues.push({ parameter: `sorts[${index}]`, detail: 'must not be null' });
      return [];
    }
    if (!(SORT_DIRECTION as readonly string[]).includes(sort.direction)) {
      issues.push({ parameter: `sorts[${index}].direction`, detail: `unknown direction "${sort.direction}"` });
      return [];
    }
    const typed: ISort = { field: sort.field, direction: sort.direction as SortDirection };
    return [typed];
  });
  let pagination: IPagination | null = null;
  try {
    pagination = toPagination(input.pagination ?? {}, options);
  } catch (error) {
    if (!(error instanceof InvalidRequestException)) throw error;
    issues.push(...error.issues.map((issue) => ({ ...issue, parameter: `pagination.${issue.parameter}` })));
  }
  if (issues.length > 0) throw new InvalidRequestException(issues);
  return new Criteria({ filters, sorts, pagination });
}