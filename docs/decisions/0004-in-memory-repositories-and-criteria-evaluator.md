# ADR-0004: Infrastructure ships in-memory repositories and a Criteria evaluator

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Write repository | An in-memory implementation of `IWriteRepository` that checks the aggregate's `version` for optimistic locking |
| Read repository | An in-memory implementation of `IReadRepository`, with `findByCriteria` |
| `Criteria` evaluator | Applies the filters, sorts and pagination of a `Criteria` to an array and returns a `PaginatedResult`. It supports every operator in `FILTER_OPERATORS` |
| Event outbox | Not in `0.2.0`. Listed under *Later* in the [roadmap](../../ROADMAP.md) |

## Context

These adapters have no framework and no database: they are for the tests and prototypes of the applications that use the kit. The read repository needs the evaluator to answer `findByCriteria`.

An outbox stores the events in the same transaction as the aggregate, so they are not lost if the process stops before publishing them. Its value comes from the database transaction; an in-memory outbox would prove nothing. The owner left it for later (2026-12-14).

## Consequences

- An application can test its handlers end to end without a database.
- The in-memory repositories are not meant for production: they keep everything in one process and lose it on restart.
- A real repository must behave as the in-memory one does on version conflicts, so the in-memory one documents that behaviour.
