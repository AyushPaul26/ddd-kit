import type { IPagination } from '../domain/querying/pagination/pagination.js';
import { InvalidRequestException, type IRequestIssue } from '../transport/errors/invalid-request.exception.js';

/** Pagination arguments of a GraphQL query, in the kit's 1-based page model. */
export interface IGraphQLPaginationInput {
  /** 1-based page number. Defaults to 1 when only `pageSize` is given. */
  readonly page?: number;
  readonly pageSize?: number;
}

const isPositiveInteger = (value: number): boolean => Number.isInteger(value) && value >= 1;

/**
 * Turns the pagination arguments of a GraphQL query into the kit's `IPagination`, with the rules
 * `parseCriteria` applies to `page` and `pageSize`: `page` is 1-based and needs `pageSize`, and
 * `pageSize` alone means page 1. Returns `null` when the query gives neither argument. Throws
 * `InvalidRequestException` with one issue per wrong argument.
 */
export function toPagination(input: IGraphQLPaginationInput): IPagination | null {
  const { page, pageSize } = input;
  if (page === undefined && pageSize === undefined) return null;
  const issues: IRequestIssue[] = [];
  if (page !== undefined && !isPositiveInteger(page)) {
    issues.push({ parameter: 'page', detail: `"${page}" is not a positive integer` });
  }
  if (pageSize === undefined) {
    issues.push({ parameter: 'pageSize', detail: 'required with page' });
  } else if (!isPositiveInteger(pageSize)) {
    issues.push({ parameter: 'pageSize', detail: `"${pageSize}" is not a positive integer` });
  }
  if (issues.length > 0) throw new InvalidRequestException(issues);
  // No issue means `pageSize` arrived, either with `page` or alone.
  return { page: page ?? 1, pageSize: pageSize as number };
}