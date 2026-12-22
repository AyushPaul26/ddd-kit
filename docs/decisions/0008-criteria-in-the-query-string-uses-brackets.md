# ADR-0008: A Criteria travels in the query string with bracket notation

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Filters | `filter[<field>][<operator>]=<value>`, with the operators of `FILTER_OPERATORS` |
| Sorts | `sort=<field>` ascending and `sort=-<field>` descending, comma-separated in order |
| Pagination | `page` (1-based) and `pageSize`, as in `IPagination` |
| Who writes it | `presentation` builds the query string from a `Criteria` ([ADR-0009](0009-presentation-ships-errors-pagination-and-request-state.md)) |
| Who reads it | `transport` parses it into a `Criteria` and checks it with the context's `FilterFieldRegistry` |
| Invalid input | An unknown field or a disallowed operator is a 400 Problem Details response |

Example: `?filter[name][contains]=ana&sort=-createdAt&page=2&pageSize=20`.

The `pageSize` name follows `IPagination`.

Settled in [#9](https://github.com/JSisques/ddd-kit/issues/9) (2026-12-14):

| What | Decision |
|------|----------|
| `in` lists | The key repeats once per value: `filter[status][in]=open&filter[status][in]=paid`. No separator, so a comma inside a value needs no escaping |
| Value types | Everything travels as text. `transport` converts each field with an optional `fieldTypes` map (`string`, `number`, `boolean` as `true`/`false`, `date` as ISO 8601); fields not listed stay strings. `in` only takes string or number fields, as `FilterValue` does |
| `null` | Cannot be written in 0.2.0; `presentation` throws `TypeError` |
| Empty `in` list | Cannot be written; `presentation` throws `TypeError`, since dropping the filter would match every row ([#175](https://github.com/JSisques/ddd-kit/issues/175)) |
| Repeated keys | A filter other than `in`, or `sort`, given more than once is a 400 |
| Pagination defaults | `pageSize` alone means page 1; `page` alone needs the optional `defaultPageSize`; with `defaultPageSize`, every request is paginated; an optional `maxPageSize` caps it |
| Input | The raw query string or `URLSearchParams`, never an object a framework already parsed with its own bracket rules |
| Errors | One `InvalidRequestException` issue per wrong parameter, with the parameter name, so every problem is reported at once |

## Context

Brackets are readable, cacheable and common (JSON:API uses them), and they express operators. A JSON value in one parameter is trivial to parse but unreadable in URLs and logs. Plain parameters cannot express operators without odd conventions.

## Consequences

- The kit needs a small parser of its own, with no dependency.
- `presentation` and `transport` share one format, tested from both sides.
