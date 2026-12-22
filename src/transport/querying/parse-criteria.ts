import { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { FilterFieldRegistry } from '../../domain/querying/filter-field-registry/filter-field-registry.js';
import { InvalidFilterFieldException } from '../../domain/querying/filter-field-registry/invalid-filter-field.exception.js';
import type { IFilter } from '../../domain/querying/filter/filter.js';
import { FILTER_OPERATOR, type FilterOperator } from '../../domain/querying/filter/filter-operator.constants.js';
import type { FilterValue } from '../../domain/querying/filter/filter-value.js';
import type { IPagination } from '../../domain/querying/pagination/pagination.js';
import type { ISort } from '../../domain/querying/sort/sort.js';
import { InvalidRequestException, type IRequestIssue } from '../errors/invalid-request.exception.js';

/** How the text of a filter value is converted. Fields not listed stay strings. */
export type FilterFieldType = 'string' | 'number' | 'boolean' | 'date';

export interface IParseCriteriaOptions {
  /** The fields and operators callers may use. Sorts are checked against it too. */
  fields: FilterFieldRegistry;
  fieldTypes?: Readonly<Record<string, FilterFieldType>>;
  /** Paginates every request: page 1 at this size when the query gives no pagination. */
  defaultPageSize?: number;
  maxPageSize?: number;
}

const FILTER_KEY = /^filter\[([^\]]+)\]\[([^\]]+)\]$/;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

interface IFilterGroup {
  readonly parameter: string;
  readonly field: string;
  readonly operator: FilterOperator;
  readonly values: string[];
}

type Converted = { value: string | number | boolean | Date } | { issue: string };

const convert = (text: string, type: FilterFieldType): Converted => {
  if (type === 'number') {
    const value = Number(text);
    return text.trim() !== '' && Number.isFinite(value) ? { value } : { issue: `"${text}" is not a number` };
  }
  if (type === 'boolean') {
    return text === 'true' || text === 'false' ? { value: text === 'true' } : { issue: `"${text}" is not true or false` };
  }
  if (type === 'date') {
    const value = new Date(text);
    return text.trim() !== '' && !Number.isNaN(value.getTime()) ? { value } : { issue: `"${text}" is not a date` };
  }
  return { value: text };
};

/** Runs the registry rule on one filter or sort, and returns its message instead of throwing. */
const registryIssue = (fields: FilterFieldRegistry, criteria: Criteria): string | undefined => {
  try {
    fields.assertAllowed(criteria);
    return undefined;
  } catch (error) {
    if (error instanceof InvalidFilterFieldException) return error.message;
    throw error;
  }
};

/**
 * Reads a `Criteria` from a query string written as ADR-0008 describes:
 * `filter[<field>][<operator>]=<value>` (repeated for each value of `in`), `sort=-createdAt,name`,
 * `page` and `pageSize`. Pass the raw query string or `URLSearchParams`, not an object a framework
 * already parsed with its own bracket rules. Other parameters are ignored.
 *
 * Every field and operator is checked with the context's `FilterFieldRegistry`. Throws
 * `InvalidRequestException` with one issue per wrong parameter.
 */
export function parseCriteria(query: string | URLSearchParams, options: IParseCriteriaOptions): Criteria {
  const params = typeof query === 'string' ? new URLSearchParams(query.replace(/^\?/, '')) : query;
  const issues: IRequestIssue[] = [];
  const groups = new Map<string, IFilterGroup>();

  for (const [parameter, text] of params) {
    if (!parameter.startsWith('filter[')) continue;
    const match = FILTER_KEY.exec(parameter);
    if (match === null) {
      issues.push({ parameter, detail: 'expected filter[<field>][<operator>]' });
      continue;
    }
    const [, field = '', operator = ''] = match;
    if (!(FILTER_OPERATOR as readonly string[]).includes(operator)) {
      issues.push({ parameter, detail: `unknown operator "${operator}"` });
      continue;
    }
    const group = groups.get(parameter) ?? { parameter, field, operator: operator as FilterOperator, values: [] };
    group.values.push(text);
    groups.set(parameter, group);
  }

  const filters = [...groups.values()].flatMap((group) => {
    const filter = toFilter(group, options);
    if ('detail' in filter) {
      issues.push(filter);
      return [];
    }
    const detail = registryIssue(options.fields, new Criteria({ filters: [filter] }));
    if (detail === undefined) return [filter];
    issues.push({ parameter: group.parameter, detail });
    return [];
  });

  const sorts = parseSorts(params, options.fields, issues);
  const pagination = parsePagination(params, options, issues);

  if (issues.length > 0) throw new InvalidRequestException(issues);
  return new Criteria({ filters, sorts, pagination });
}

function toFilter(group: IFilterGroup, options: IParseCriteriaOptions): IFilter | IRequestIssue {
  const { parameter, field, operator, values } = group;
  const type = options.fieldTypes?.[field] ?? 'string';
  if (operator !== 'in' && values.length > 1) return { parameter, detail: 'given more than once' };
  if (operator === 'in' && type !== 'string' && type !== 'number') {
    return { parameter, detail: 'in only accepts string or number fields' };
  }
  const converted = values.map((text) => convert(text, type));
  const failed = converted.find((result) => 'issue' in result);
  if (failed !== undefined && 'issue' in failed) return { parameter, detail: failed.issue };
  const typed = converted.map((result) => ('value' in result ? result.value : ''));
  const value = (operator === 'in' ? typed : typed[0]) as FilterValue;
  return { field, operator, value };
}

function parseSorts(params: URLSearchParams, fields: FilterFieldRegistry, issues: IRequestIssue[]): ISort[] {
  const all = params.getAll('sort');
  if (all.length === 0) return [];
  if (all.length > 1) {
    issues.push({ parameter: 'sort', detail: 'given more than once' });
    return [];
  }
  const text = all[0] ?? '';
  const sorts = text.split(',').map((part): ISort | undefined => {
    const descending = part.startsWith('-');
    const field = descending ? part.slice(1) : part;
    return field === '' ? undefined : { field, direction: descending ? 'desc' : 'asc' };
  });
  if (sorts.includes(undefined)) {
    issues.push({ parameter: 'sort', detail: `empty field in "${text}"` });
    return [];
  }
  const valid = sorts as ISort[];
  const detail = registryIssue(fields, new Criteria({ sorts: valid }));
  if (detail !== undefined) issues.push({ parameter: 'sort', detail });
  return valid;
}

function parsePositiveInteger(params: URLSearchParams, parameter: string, issues: IRequestIssue[]): number | undefined {
  const text = params.get(parameter);
  if (text === null) return undefined;
  if (!POSITIVE_INTEGER.test(text)) {
    issues.push({ parameter, detail: `"${text}" is not a positive integer` });
    return undefined;
  }
  const value = Number(text);
  if (Number.isSafeInteger(value)) return value;
  issues.push({ parameter, detail: 'too large' });
  return undefined;
}

function parsePagination(
  params: URLSearchParams,
  options: IParseCriteriaOptions,
  issues: IRequestIssue[],
): IPagination | null {
  const hasPage = params.has('page');
  const hasPageSize = params.has('pageSize');
  const page = parsePositiveInteger(params, 'page', issues);
  const pageSize = parsePositiveInteger(params, 'pageSize', issues) ?? (hasPageSize ? undefined : options.defaultPageSize);
  if ((hasPage && page === undefined) || (hasPageSize && pageSize === undefined)) return null;
  if (pageSize === undefined) {
    if (hasPage) issues.push({ parameter: 'pageSize', detail: 'required with page' });
    return null;
  }
  if (options.maxPageSize !== undefined && pageSize > options.maxPageSize) {
    issues.push({ parameter: 'pageSize', detail: `must be at most ${options.maxPageSize}` });
    return null;
  }
  return { page: page ?? 1, pageSize };
}
