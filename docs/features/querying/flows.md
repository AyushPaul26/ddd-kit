---
title: Querying — flows
owner: Javier Plaza Sisqués
sources:
  - src/transport/querying/parse-criteria.ts
  - src/infrastructure/querying/apply-criteria.ts
  - src/infrastructure/repositories/in-memory-read-repository.ts
  - src/domain/querying/filter-field-registry/**
  - src/presentation/querying/**
  - tests/contracts/criteria-query-string.spec.ts
verified: 4794b3d
status: current
---

# Flows

The round trip of one list request, from a URL the frontend built to the page it renders. The kit has no HTTP
server: the application's framework calls `parseCriteria` and sends the `PaginatedResult` as JSON
([ADR-0008](../../decisions/0008-criteria-in-the-query-string-uses-brackets.md),
[ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)).

## Read a list (happy path)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Frontend
    participant W as criteriaToQueryString
    participant API as Framework route
    participant P as parseCriteria
    participant R as FilterFieldRegistry
    participant RR as IReadRepository in memory
    participant AC as applyCriteria
    participant V as toPageViewModel
    U->>FE: opens the list, page 2
    FE->>W: Criteria (contains 'ana', sort -createdAt)
    W-->>FE: "filter[name][contains]=ana&sort=-createdAt&page=2&pageSize=20"
    FE->>API: GET /books with the query string
    API->>P: parseCriteria(rawQuery, { fields, fieldTypes })
    P->>P: URLSearchParams, group the filter[field][operator] keys
    P->>P: convert each value by fieldTypes
    P->>R: assertAllowed(new Criteria({ filters: [filter] }))
    R-->>P: ok (else throws InvalidFilterFieldException)
    P-->>API: Criteria
    API->>RR: findByCriteria(criteria)
    RR->>AC: applyCriteria(views, criteria, readField)
    AC-->>RR: PaginatedResult
    RR-->>API: PaginatedResult (200 JSON: items, total, page, pageSize)
    API-->>FE: JSON
    FE->>V: toPageViewModel(json)
    V-->>FE: IPageViewModel (+ totalPages, hasPrevious, hasNext)
    FE-->>U: page 2 of N
```

`totalPages` is a getter on `PaginatedResult`, so it does **not** survive JSON; that is exactly what
`toPageViewModel` recomputes, and its spec reads a `JSON.parse(JSON.stringify(result))` to prove it
(`src/presentation/querying/page-view-model.spec.ts`).

## Building the query string on the client

`criteriaToQueryString(criteria)` (`src/presentation/querying/criteria-to-query-string.ts`):

1. Filters in order, one `filter[<field>][<operator>]=<value>` each; `in` repeats the key once per value.
   Field names and values go through `encodeURIComponent`, so `a&b = c,d` becomes `a%26b%20%3D%20c%2Cd`.
2. One `sort=` parameter joining the sorts with `,`, `-` prefixed for `desc`, field names encoded.
3. `page=` and `pageSize=` when `criteria.pagination` is not `null`. No leading `?`.

Invalid input on this side raises a native `TypeError`, not a kit exception:

| Input | Error message |
|---|---|
| `value === null` on any filter | `Filter on "<field>": null cannot be written in a query string` |
| `operator === 'in'` with a non-array value | `Filter on "<field>": in needs a list of values` |
| a filter other than `in` with an array value | `Filter on "<field>": only in takes a list of values` |

> Inferred: these are programming errors in the caller, not user input, so the kit throws instead of defining an
> exception code. `transport` has no matching reader for `null` either, which is why ADR-0008 says `null`
> cannot be written in `0.2.0`.

## Applying the criteria

`applyCriteria(items, criteria, readField?)` (`src/infrastructure/querying/apply-criteria.ts`) runs three steps
in this order, on a copy of the input:

```mermaid
flowchart LR
    input["items (readonly)"] --> f["filters: every filter must match (AND)"]
    f --> s["sorts in order, nulls last in both directions"]
    s --> p{"pagination?"}
    p -->|null| one["all matches, page 1, pageSize = total"]
    p -->|set| slice["slice((page-1)*pageSize, +pageSize)"]
    one --> out["PaginatedResult"]
    slice --> out
```

- Fields are read through `readField`, defaulting to dotted paths (`readDottedPath`); `InMemoryReadRepository`
  passes its own `options.readField` when the context gives one.
- Filters run before pagination, so `total` counts every match, and a page past the last one gives an empty
  `items` with the full `total`.
- Values of different types never match in a filter, and a missing field (`undefined`) matches only `eq null`.

## Invalid input: reading a query string

`parseCriteria` collects **every** problem and throws once, as `InvalidRequestException`
(`INVALID_REQUEST`, HTTP 400), so the client sees all of them at once.

```mermaid
flowchart TB
    q["query string or URLSearchParams"] --> lead["strip a leading '?'"]
    lead --> filters{"parameter starts with 'filter[' ?"}
    filters -->|no| skip["ignored, other parameters are not a criteria"]
    filters -->|yes| shape{"matches filter[field][operator] ?"}
    shape -->|no| i1["issue: expected filter[field][operator]"]
    shape -->|yes| op{"operator in FILTER_OPERATORS ?"}
    op -->|no| i2["issue: unknown operator"]
    op -->|yes| type{"value converts by fieldTypes ?"}
    type -->|no| i3["issue: value is not a number, true/false, or a date"]
    type -->|yes| shape2{"repeated key? in or not?"}
    shape2 -->|repeated, not in| i4["issue: given more than once"]
    shape2 -->|"in on boolean or date field"| i5["issue: in only accepts string or number fields"]
    shape2 -->|ok| reg{"FilterFieldRegistry allows field and operator?"}
    reg -->|no| i6["issue: Invalid filter field: unknown field / operator not allowed"]
    i1 --> throw
    i2 --> throw
    i3 --> throw
    i4 --> throw
    i5 --> throw
    i6 --> throw
    sortbad["sort given twice, empty field, unknown field"] --> throw
    pagebad["page/pageSize not a positive integer, page without pageSize, pageSize over maxPageSize"] --> throw
    throw["throw InvalidRequestException with one issue per parameter"]
    reg -->|yes| ok["return Criteria"]
```

Order of the issues follows the code: filters first (in `URLSearchParams` order), then `sort`, then `page` and
`pageSize`. A `sort` given twice is reported once and the sorts are dropped; the same happens for the
pagination parameters.

Grounded in `src/transport/querying/parse-criteria.ts` and its spec
`src/transport/querying/parse-criteria.spec.ts`. `transport` must receive the raw query string or
`URLSearchParams`, never an object a framework already parsed with its own bracket rules (ADR-0008).

## Round-trip contract

```mermaid
sequenceDiagram
    autonumber
    participant T as tests/contracts/criteria-query-string.spec.ts
    participant P as criteriaToQueryString (presentation)
    participant R as parseCriteria (transport)
    T->>P: Criteria with contains, in, gte, eq and lt filters, two sorts, page 3 of 50
    P-->>T: query string
    T->>R: parseCriteria(queryString, { fields, fieldTypes })
    R-->>T: Criteria
    T->>T: expect(parsed).toEqual(criteria)
```

The test is the only place that keeps both sides of ADR-0008 in step, because `presentation` and `transport`
may not import each other (`tests/architecture/layers.spec.ts`).

## See also

[Overview](README.md) · [Data model](data.md) · [Glossary](../../glossary.md) ·
[ADR-0004](../../decisions/0004-in-memory-repositories-and-criteria-evaluator.md) ·
[ADR-0008](../../decisions/0008-criteria-in-the-query-string-uses-brackets.md) ·
[ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)

## Open questions

- Does a real read repository keep the same semantics as `applyCriteria` (nulls last, `contains`
  case-sensitive, `undefined` matching `eq null`)? Nothing in the kit enforces it for a SQL adapter.
  `TBD (owner: Javier Plaza Sisqués)`
- Should `criteriaToQueryString` accept a `null` value in a later release, and how would `transport` read it?
  `TBD (owner: Javier Plaza Sisqués)`