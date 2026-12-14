# ADR-0005: Error responses are RFC 9457 Problem Details

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Format | [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details: `type`, `title`, `status`, `detail`, `instance`, with media type `application/problem+json` |
| Exception code | Carried as an extension member, `code` |
| Validation errors | Carry the failing fields as an extension member ([ADR-0007](0007-input-is-validated-through-standard-schema.md)) |
| Status | Comes from the registry of [ADR-0006](0006-http-status-comes-from-a-per-context-registry.md) |
| Successful responses | Not wrapped in an envelope |

## Context

RFC 9457 is the HTTP standard for error bodies, so clients and tools already understand it. A custom `{ data, error }` envelope would be more uniform for one frontend but is not a standard, and offering both formats would double what has to be kept and tested.

## Consequences

- `presentation` parses the same format `transport` writes ([ADR-0009](0009-presentation-ships-errors-pagination-and-request-state.md)).
- `transport` builds the body; sending it is the job of the HTTP framework the application uses.
