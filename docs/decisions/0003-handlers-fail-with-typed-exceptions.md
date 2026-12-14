# ADR-0003: Handlers return their value and fail with typed exceptions

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Success | A handler returns its value directly, with no wrapper |
| Failure | A handler throws. Domain rules fail with `DomainException`; application failures fail with `ApplicationException` |
| `ApplicationException` | Same shape as `DomainException`: a `code` typed as a literal, declared once as `static readonly CODE`, and an optional `cause` |
| Mapping to responses | `transport` maps every exception to a response ([ADR-0005](0005-errors-are-rfc-9457-problem-details.md), [ADR-0006](0006-http-status-comes-from-a-per-context-registry.md)) |

The name `ApplicationException` is an assumption; the issue may rename it.

## Context

The domain already fails with `DomainException` and a typed `code`, and every bounded context adds its own exceptions. A `Result<T, E>` type at the application boundary would duplicate that error model and force every handler to wrap its return. Using both would leave two conventions to keep in step.

## Consequences

- One error model from the domain to the response.
- The type of a handler does not say which errors it can throw; its tests and its documentation do.
- Callers compare `error.code` against the class constant, as they already do with domain exceptions.
