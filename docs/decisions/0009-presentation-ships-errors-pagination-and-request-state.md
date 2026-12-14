# ADR-0009: Presentation ships a Problem Details client, a pagination view model and a request state

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Problem Details client | Parses an RFC 9457 response ([ADR-0005](0005-errors-are-rfc-9457-problem-details.md)) into a typed error with its `code` and its errors per field, to show them in forms |
| Pagination view model | One page as the UI uses it: items, total, page, page size and whether there is a next page, plus the helper that writes a `Criteria` to the query string ([ADR-0008](0008-criteria-in-the-query-string-uses-brackets.md)) |
| Request state | A type for idle, loading, success and error, with no framework; each application connects it to React, Vue or another |
| Base presenter | Not in `0.2.0` |

## Context

`presentation` is the frontend side of `transport`: what one writes, the other reads. A base presenter that turns read models into view models helps large applications but is one layer too many in small ones, so the owner left it out (2026-12-14).

## Consequences

- The frontend handles errors and pages without knowing how `transport` builds them.
- No UI framework enters the kit.
