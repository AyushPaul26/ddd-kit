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

How `in` lists and non-string values are written is settled in the `transport` issue. The `pageSize` name follows `IPagination` and is an assumption.

## Context

Brackets are readable, cacheable and common (JSON:API uses them), and they express operators. A JSON value in one parameter is trivial to parse but unreadable in URLs and logs. Plain parameters cannot express operators without odd conventions.

## Consequences

- The kit needs a small parser of its own, with no dependency.
- `presentation` and `transport` share one format, tested from both sides.
