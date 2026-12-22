---
title: Querying — overview
owner: Javier Plaza Sisqués
sources:
  - src/domain/querying/**
  - src/domain/repositories/read.repository.ts
  - src/infrastructure/querying/**
  - src/infrastructure/repositories/in-memory-read-repository.ts
  - src/transport/querying/**
  - src/presentation/querying/**
  - tests/contracts/criteria-query-string.spec.ts
verified: 4794b3d
status: current
---

# Querying

How an application asks for a filtered, sorted, paginated list of read models. The whole feature turns on one
value object, [Criteria](../../glossary.md): `presentation` writes it to a query string, `transport`
parses it back, `domain`/`infrastructure` apply it, and `presentation` reads the page back. The format is
bracket notation ([ADR-0008](../../decisions/0008-criteria-in-the-query-string-uses-brackets.md)) and the
evaluator is framework-free ([ADR-0004](../../decisions/0004-in-memory-repositories-and-criteria-evaluator.md)).

Main use cases:

- A read model list: `readRepository.findByCriteria(criteria)` returns a `PaginatedResult`.
- An HTTP list endpoint: `parseCriteria(queryString, { fields })` turns `?filter[name][contains]=ana&sort=-createdAt&page=2&pageSize=20` into a `Criteria`.
- A frontend list: `criteriaToQueryString(criteria)` builds that URL, `toPageViewModel(page)` adds the fields the pagination controls need.

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph pres["presentation"]
        c2qs["criteriaToQueryString"]
        pwm["toPageViewModel"]
    end
    subgraph trans["transport"]
        pc["parseCriteria"]
        esr["ErrorStatusRegistry"]
    end
    subgraph dom["domain"]
        crit["Criteria (filters, sorts, pagination)"]
        ffr["FilterFieldRegistry.assertAllowed"]
        pr["PaginatedResult"]
        rd["IReadRepository.findByCriteria"]
        iffe["InvalidFilterFieldException"]
    end
    subgraph infra["infrastructure"]
        ac["applyCriteria"]
        imrr["InMemoryReadRepository"]
    end
    ui["Frontend"]
    http["Framework route"]

    ui -->|"Criteria"| c2qs -->|query string| http
    http --> pc
    pc -->|"check fields"| ffr
    ffr -.->|throws| iffe
    pc -->|Criteria| rd
    rd -.-> imrr
    imrr --> ac
    ac --> pr
    pr -->|JSON| pwm -->|IPageViewModel| ui
    esr -.->|"INVALID_FILTER_FIELD -> 400"| http
```

| Component | Responsibility | Code |
|---|---|---|
| `Criteria` | Immutable description of a query: `filters`, `sorts`, `pagination`; `addFilter`, `addSort`, `paginate` each return a new instance | `src/domain/querying/criteria/criteria.ts:Criteria` |
| `IFilter` | One predicate: `field`, `operator`, `value` | `src/domain/querying/filter/filter.ts:IFilter` |
| `FilterOperator` / `FILTER_OPERATOR` | The eight operators, runtime list and type from one source | `src/domain/querying/filter/filter-operator.constants.ts` |
| `FilterValue` | What a filter can carry; deliberately no `any` or `unknown` | `src/domain/querying/filter/filter-value.ts:FilterValue` |
| `ISort` / `SortDirection` | One sort key and its direction (`SORT_DIRECTION`) | `src/domain/querying/sort/sort.ts`, `src/domain/querying/sort/sort-direction.constants.ts` |
| `IPagination` | `page` (1-based) and `pageSize` | `src/domain/querying/pagination/pagination.ts:IPagination` |
| `FilterFieldRegistry` | Whitelist of filterable and sortable fields with the operators each accepts; `assertAllowed(criteria)` | `src/domain/querying/filter-field-registry/filter-field-registry.ts:FilterFieldRegistry` |
| `InvalidFilterFieldException` | Code `INVALID_FILTER_FIELD`: unknown field or disallowed operator | `src/domain/querying/filter-field-registry/invalid-filter-field.exception.ts` |
| `PaginatedResult<T>` | One page: `items`, `total`, `page`, `pageSize`, and the getter `totalPages` | `src/domain/querying/paginated-result.ts:PaginatedResult` |
| `IReadRepository` | Read port: `findById`, `findByCriteria`; returns read models, never aggregates | `src/domain/repositories/read.repository.ts:IReadRepository` |
| `applyCriteria` | Filters (AND), sorts in order, then paginates an array, as a database would | `src/infrastructure/querying/apply-criteria.ts:applyCriteria` |
| `InMemoryReadRepository` | `put`, `remove`, `findById`, `findByCriteria`; delegates to `applyCriteria`, with a configurable `readField` | `src/infrastructure/repositories/in-memory-read-repository.ts:InMemoryReadRepository` |
| `parseCriteria` | Reads a `Criteria` from a raw query string or `URLSearchParams`, converts values by `fieldTypes`, checks the registry | `src/transport/querying/parse-criteria.ts:parseCriteria` |
| `criteriaToQueryString` | Writes a `Criteria` as a query string without the leading `?` | `src/presentation/querying/criteria-to-query-string.ts:criteriaToQueryString` |
| `toPageViewModel` | Adds `totalPages`, `hasPrevious`, `hasNext` to a page that arrived as JSON | `src/presentation/querying/page-view-model.ts:toPageViewModel` |

Layer rule: `presentation` and `transport` never import each other; the contract test
`tests/contracts/criteria-query-string.spec.ts` writes with `criteriaToQueryString` and reads back with
`parseCriteria`, and expects an exact `toEqual` with the original `Criteria`, to keep both sides of ADR-0008 in
step. `tests/architecture/layers.spec.ts` enforces that no adapter imports another.

## Error model

| Failure | Thrown by | Code | HTTP status |
|---|---|---|---|
| Unknown field or disallowed operator (filter or sort) | `FilterFieldRegistry.assertAllowed` | `INVALID_FILTER_FIELD` | 400 (`KIT_STATUSES`) |
| Same, collected with every other bad parameter | `parseCriteria` as `InvalidRequestException` | `INVALID_REQUEST` | 400 (`KIT_STATUSES`) |
| `null` filter value written to a query string | `criteriaToQueryString` | native `TypeError` | not mapped |
| `in` with a non-array value, or a non-`in` filter with an array | `criteriaToQueryString` | native `TypeError` | not mapped |

`parseCriteria` reports **one issue per wrong parameter** and throws once at the end, so the client sees every
problem at once (ADR-0008). `ErrorStatusRegistry` maps unregistered codes to 500
(`src/transport/errors/error-status-registry.ts`).

## Depends on / used by

- Uses: nothing outside `src/`; `Criteria` and `PaginatedResult` are plain `domain` types.
- Used by: any read side. The kit ships no HTTP route or query controller: `transport` builds the `Criteria`,
  the application's framework sends the response, and the presentation layer is the frontend side
  ([ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)).

## See also

[Data model](data.md) · [Flows](flows.md) · [Glossary](../../glossary.md) · ADRs:
[0004](../../decisions/0004-in-memory-repositories-and-criteria-evaluator.md) (evaluator and in-memory read
repository),
[0008](../../decisions/0008-criteria-in-the-query-string-uses-brackets.md) (bracket format),
[0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md) (pagination view model)

No `states.md`: a `Criteria`, a `Filter` and a `PaginatedResult` are frozen values with no lifecycle. The
querying feature has no persisted data of its own, so its `data.md` documents the type model instead of an
entity/relationship diagram.

## Open questions

- Where does a real `IReadRepository` come from (SQL, a document store, a projection) and who owns the
  `FieldReader` mapping it uses? `TBD (owner: Javier Plaza Sisqués)`
- Should `pageSize` have a kit-wide default cap, or stay per context through `maxPageSize`?
  `TBD (owner: Javier Plaza Sisqués)`