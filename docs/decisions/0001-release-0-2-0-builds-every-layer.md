# ADR-0001: Release 0.2.0 builds every layer

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Scope | `application`, `infrastructure`, `transport` and `presentation`, all in `0.2.0` |
| Order | The dependency rule of the layers decides it: `application` first, then `infrastructure`, then `transport` and `presentation` |
| Version | One minor release. Each piece merges to `main` as its own pull request; release-please keeps the `0.2.0` release pull request open until the last piece is in |
| Left for later | An event outbox ([ADR-0004](0004-in-memory-repositories-and-criteria-evaluator.md)) |

| Layer | What it ships | ADR |
|-------|---------------|-----|
| `application` | Command, query and event bus ports, handler contracts, `ApplicationException` | [ADR-0002](0002-buses-are-application-ports-with-in-memory-adapters.md), [ADR-0003](0003-handlers-fail-with-typed-exceptions.md) |
| `infrastructure` | In-memory buses, in-memory repositories, in-memory `Criteria` evaluator | [ADR-0002](0002-buses-are-application-ports-with-in-memory-adapters.md), [ADR-0004](0004-in-memory-repositories-and-criteria-evaluator.md) |
| `transport` | Problem Details errors, the status registry, input validation, `Criteria` from the query string | [ADR-0005](0005-errors-are-rfc-9457-problem-details.md) to [ADR-0008](0008-criteria-in-the-query-string-uses-brackets.md) |
| `presentation` | Problem Details client, pagination view model, request state, `Criteria` to the query string | [ADR-0008](0008-criteria-in-the-query-string-uses-brackets.md), [ADR-0009](0009-presentation-ships-errors-pagination-and-request-state.md) |

## Context

`0.1.0` shipped only the `domain` layer. The other four subpath exports exist but are empty, and `tests/architecture/layers.spec.ts` already enforces which layer may import which.

The owner chose to build every layer in one release instead of validating `application` alone first (2026-12-14).

## Consequences

- The contracts of `application` are designed in the same release that the upper layers consume them, so a wrong contract is found before `0.2.0` ships, not after.
- `0.2.0` is the largest release so far. The order above keeps every pull request reviewable on its own.
- Nothing is framework-specific: adapters for NestJS, Express, React or a database stay in the applications that use the kit.
