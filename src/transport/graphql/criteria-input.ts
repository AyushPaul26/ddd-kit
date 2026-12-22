import { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { IFilter } from '../../domain/querying/filter/filter.js';
import { FILTER_OPERATOR, type FilterOperator } from '../../domain/querying/filter/filter-operator.constants.js';
import type { FilterValue } from '../../domain/querying/filter/filter-value.js';
import type { IPagination } from '../../domain/querying/pagination/pagination.js';
import { SORT_DIRECTION, type SortDirection } from '../../domain/querying/sort/sort-direction.constants.js';
import type { ISort } from '../../domain/querying/sort/sort.js';
import { InvalidRequestException, type IRequestIssue } from '../errors/invalid-request.exception.js';
import { toPagination, type IGraphQLPaginationInput } from './pagination-input.js';

/** A filter argument of a GraphQL query: the typed shape of the `filter[<field>][<operator>]` parameters of ADR-0008. */
export interface IGraphQLFilterInput {
  readonly field: string;
  /** One of `FILTER_OPERATOR`. Checked at runtime, because arguments arrive from the wire. */
  readonly operator: string;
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

/**
 * Builds a `Criteria` from the arguments of a GraphQL query. Filters carry the typed shape of the
 * `filter[<field>][<operator>]=<value>` parameters `parseCriteria` reads; operators and directions are
 * checked against the kit's closed sets, and pagination follows the `parseCriteria` rules for `page`
 * and `pageSize`. Throws `InvalidRequestException` with one issue per wrong argument. Which fields a
 * context allows stays the `FilterFieldRegistry` rule, but unlike `parseCriteria` this function does
 * not check fields: the caller must run the result through `FilterFieldRegistry.assertAllowed`.
 */
export function toCriteria(input: IGraphQLCriteriaInput): Criteria {
  const issues: IRequestIssue[] = [];
  const filters = (input.filters ?? []).flatMap((filter, index) => {
    const parameter = `filters[${index}]`;
    if (!(FILTER_OPERATOR as readonly string[]).includes(filter.operator)) {
      issues.push({ parameter: `${parameter}.operator`, detail: `unknown operator "${filter.operator}"` });
      return [];
    }
    if (filter.operator === 'in' && !Array.isArray(filter.value)) {
      issues.push({ parameter: `${parameter}.value`, detail: 'in needs a list of values' });
      return [];
    }
    if (filter.operator !== 'in' && Array.isArray(filter.value)) {
      issues.push({ parameter: `${parameter}.value`, detail: 'only in takes a list of values' });
      return [];
    }
    const typed: IFilter = { field: filter.field, operator: filter.operator as FilterOperator, value: filter.value };
    return [typed];
  });
  const sorts = (input.sorts ?? []).flatMap((sort, index) => {
    if (!(SORT_DIRECTION as readonly string[]).includes(sort.direction)) {
      issues.push({ parameter: `sorts[${index}].direction`, detail: `unknown direction "${sort.direction}"` });
      return [];
    }
    const typed: ISort = { field: sort.field, direction: sort.direction as SortDirection };
    return [typed];
  });
  let pagination: IPagination | null = null;
  try {
    pagination = toPagination(input.pagination ?? {});
  } catch (error) {
    if (!(error instanceof InvalidRequestException)) throw error;
    issues.push(...error.issues.map((issue) => ({ ...issue, parameter: `pagination.${issue.parameter}` })));
  }
  if (issues.length > 0) throw new InvalidRequestException(issues);
  return new Criteria({ filters, sorts, pagination });
}