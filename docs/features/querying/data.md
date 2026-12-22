---
title: Querying — data model
owner: Javier Plaza Sisqués
sources:
  - src/domain/querying/**
  - src/infrastructure/querying/apply-criteria.ts
  - src/transport/querying/parse-criteria.ts
  - src/transport/graphql/criteria-input.ts
  - src/transport/graphql/pagination-input.ts
  - src/presentation/querying/**
verified: 6408c30
status: current
---

# Data model

This library ships no storage, so there is no entity/relationship diagram: the data of this feature is the type
model of a query and of a page, plus the constants that fix the operators, the directions and the limits.

## Type model

```mermaid
classDiagram
    class Criteria {
        +filters IFilter[]
        +sorts ISort[]
        +pagination IPagination or null
        +addFilter(filter) Criteria
        +addSort(sort) Criteria
        +paginate(pagination) Criteria
    }
    class IFilter {
        <<interface>>
        +field string
        +operator FilterOperator
        +value FilterValue
    }
    class ISort {
        <<interface>>
        +field string
        +direction SortDirection
    }
    class IPagination {
        <<interface>>
        +page number
        +pageSize number
    }
    class FilterFieldRegistry {
        +has(field) boolean
        +assertAllowed(criteria) void
    }
    class InvalidFilterFieldException
    class PaginatedResult~T~ {
        +items T[]
        +total number
        +page number
        +pageSize number
        +totalPages() number
    }
    class IPageData~T~ {
        <<interface>>
        +items T[]
        +total number
        +page number
        +pageSize number
    }
    class IPageViewModel~T~ {
        <<interface>>
        +totalPages number
        +hasPrevious boolean
        +hasNext boolean
    }

    Criteria "1" *-- "0..*" IFilter
    Criteria "1" *-- "0..*" ISort
    Criteria "1" *-- "0..1" IPagination
    FilterFieldRegistry ..> Criteria : assertAllowed
    FilterFieldRegistry ..> InvalidFilterFieldException : throws
    PaginatedResult <.. IPageData~T~ : serialized over JSON
    IPageData~T~ <|-- IPageViewModel~T~
```

`Criteria`, `PaginatedResult` and the view model returned by `toPageViewModel` are frozen: `Object.freeze` in
the constructors and in `toPageViewModel` (`src/domain/querying/criteria/criteria.ts`,
`src/domain/querying/paginated-result.ts`, `src/presentation/querying/page-view-model.ts`). Every `add*` and
`paginate` returns a new `Criteria`, so a criteria is safe to share and to reuse as a base.

## Data dictionary

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `Criteria.filters` | `readonly IFilter[]` | Predicates that must **all** match (AND, `applyCriteria`) | any number; empty means "no filter" | `Criteria.addFilter`, `parseCriteria`, `toCriteria` |
| `Criteria.sorts` | `readonly ISort[]` | Sort keys, applied in order; the first decides, the next breaks ties | any number; empty means "input order" | `Criteria.addSort`, `parseCriteria`, `toCriteria` |
| `Criteria.pagination` | `IPagination \| null` | `null` means "no pagination": everything on one page | — | `Criteria.paginate`, `parseCriteria`, `toCriteria` |
| `IFilter.field` | `string` | Field of the read model; dotted paths such as `author.name` are read through the default `readDottedPath` | must be in the `FilterFieldRegistry` when it comes from the wire | caller, `parseCriteria` or `toCriteria` |
| `IFilter.operator` | `FilterOperator` | How the value is compared | see **Operators** below | caller, `parseCriteria` or `toCriteria` |
| `IFilter.value` | `FilterValue` | `string \| number \| boolean \| Date \| null \| readonly (string \| number)[]` | an array only with `in`; `null` matches only `eq` | caller, `parseCriteria` (converted by `fieldTypes`) or `toCriteria` (not converted) |
| `ISort.field` | `string` | Field to sort on, dotted paths allowed | must be in the `FilterFieldRegistry` when it comes from the wire | caller, `parseCriteria` or `toCriteria` |
| `ISort.direction` | `SortDirection` | `'asc'` or `'desc'` (`SORT_DIRECTION`) | only those two | caller, `parseCriteria` (`-` prefix means `desc`) or `toCriteria` |
| `IPagination.page` | `number` | 1-based page number | positive integer; `1` when only `pageSize` is given | caller, `parseCriteria` or `toPagination` |
| `IPagination.pageSize` | `number` | Items per page | positive integer, at most `maxPageSize` when the context sets one | caller, `parseCriteria` or `toPagination` (`defaultPageSize` when absent) |
| `PaginatedResult.items` | `readonly T[]` | The page's read models; a frozen copy, never the input array | — | `applyCriteria` |
| `PaginatedResult.total` | `number` | Number of matches before pagination | `>= 0` | `applyCriteria` |
| `PaginatedResult.page` / `.pageSize` | `number` | Echo of the requested page; with no pagination, `1` and the number of matches | — | `applyCriteria` |
| `PaginatedResult.totalPages` | getter `number` | `pageSize === 0 ? 0 : ceil(total / pageSize)` | `>= 0` | computed |
| `IPageData` / `IPageViewModel` | interfaces | What a page looks like over JSON and in the UI | — | `toPageViewModel` |

### Operators

`FILTER_OPERATOR = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'contains']`
(`src/domain/querying/filter/filter-operator.constants.ts`). Semantics in `applyCriteria`'s `matches`
(`src/infrastructure/querying/apply-criteria.ts`):

| Operator | Matches | Notes |
|---|---|---|
| `eq` | `Object.is(actual, value)` | Also matches when the item has no value (`undefined`) and the filter is `null`; dates compare by `getTime()` |
| `neq` | the negation of `eq` | Includes items where the field is missing or `null` and the value is not `null` |
| `gt`, `gte`, `lt`, `lte` | ordered comparison of `number` or `string` | Values of different types (after dates become numbers), or `null`/`undefined` on either side, never match |
| `in` | the value appears in the list | `FilterValue` allows only strings and numbers inside the list, so an item with `null` never matches; an empty list matches nothing |
| `contains` | `actual.includes(value)` | Case-sensitive, and only when both sides are strings |

Dates are normalized to their epoch milliseconds before any comparison (`normalize`).

### Sort rules

`compareForSort` (`src/infrastructure/querying/apply-criteria.ts`):

- `null` and `undefined` go **last in both directions**.
- Values of the same primitive type compare directly; a `Date` compares by time.
- Values of different types fall back to comparing `String(value)`; the filter step does **not** do that, it
  requires the same type.
- Equal values keep the input order: `applyCriteria` sorts a copy with `Array.prototype.sort`, which is stable,
  and the input array is never reordered or changed.

### Pagination defaults and limits

What `parseCriteria` enforces (`src/transport/querying/parse-criteria.ts:parsePagination`) and what
`applyCriteria` does with it:

| Case | Result |
|---|---|
| No `page`, no `pageSize`, no `defaultPageSize` | `pagination = null`: every match on one page, `page = 1`, `pageSize = total` |
| Only `pageSize` | `{ page: 1, pageSize }` |
| Only `page` with `defaultPageSize` | `{ page, pageSize: defaultPageSize }` |
| Only `page`, no `defaultPageSize` | issue `pageSize: "required with page"`, no pagination |
| Neither, with `defaultPageSize` | `{ page: 1, pageSize: defaultPageSize }` (every request is paginated) |
| `page` or `pageSize` not matching `/^[1-9]\d*$/` | issue `"<text>" is not a positive integer`; `0` and negatives are rejected |
| `page` or `pageSize` given twice | no issue: the first value is used |
| Digit string too large to be a finite number | no issue and `pagination = null`, even with `defaultPageSize` or `maxPageSize` (see **Open questions**) |
| `pageSize > maxPageSize` | issue `pageSize: "must be at most <maxPageSize>"` |
| Page beyond the last | an empty `items` with the full `total` |

The kit ships **no default page size and no default cap**: both are per context, through `defaultPageSize` and
`maxPageSize` in `IParseCriteriaOptions`.

### Filter value types in the query string

`FilterFieldType = 'string' | 'number' | 'boolean' | 'date'`, given per field through `fieldTypes`
(`src/transport/querying/parse-criteria.ts`). Fields not listed stay strings.

| Type | Accepted text | Conversion |
|---|---|---|
| `string` | anything | as it is |
| `number` | `Number(text)` finite and not blank | `Number`; blank or `Infinity` is an issue `"<text>" is not a number` |
| `boolean` | exactly `true` or `false` | `true`/`false`; anything else is an issue |
| `date` | anything `new Date(text)` accepts, not blank | `Date`; otherwise an issue `"<text>" is not a date` |
| `in` on a field | only `string` and `number` fields | `boolean` and `date` fields give the issue `in only accepts string or number fields` |

### GraphQL arguments

`toCriteria(input, options)` (`src/transport/graphql/criteria-input.ts`) takes `filters`, `sorts` and
`pagination`, each optional; an explicit `null` counts as not given. It reports every problem in one
`InvalidRequestException`, with parameters such as `filters[0].value` or `pagination.pageSize`.

| Argument | Rule |
|---|---|
| list item | must not be `null` |
| `filters[].operator` | one of `FILTER_OPERATOR` |
| `filters[].value` | required, and an explicit `null` is a value; `in` needs a list of strings and numbers; other operators take a string, number, boolean, `Date` or `null` |
| `sorts[].direction` | `asc` or `desc` |
| `field` | not checked: call `FilterFieldRegistry.assertAllowed` on the result |
| `pagination` | `toPagination`: `page` and `pageSize` must be positive integers; `defaultPageSize`, `maxPageSize` and "`page` needs a size" work as above |

There is no `fieldTypes` here: a date stays whatever the application's GraphQL scalar produced.

## Money rules

Not applicable: this feature holds no money and does no rounding. A `PaginatedResult` counts items only.

## Retention

Not applicable: nothing is persisted. `InMemoryReadRepository` keeps a `Map` that dies with the process
(`src/infrastructure/repositories/in-memory-read-repository.ts`).

## See also

[Overview](README.md) · [Flows](flows.md) · [Glossary](../../glossary.md) ·
[ADR-0008](../../decisions/0008-criteria-in-the-query-string-uses-brackets.md)

## Open questions

- A very large `page` or `pageSize` turns pagination off in `parseCriteria`. Is that a bug to fix?
  `TBD (owner: Javier Plaza Sisqués)`
- Should `contains` be case-insensitive, or should that be the application's `readField`'s job?
  `TBD (owner: Javier Plaza Sisqués)`
- Should a kit-wide default `pageSize` or cap exist, or stay per context?
  `TBD (owner: Javier Plaza Sisqués)`