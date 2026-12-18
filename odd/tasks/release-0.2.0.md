# Release 0.2.0 implementation

Objective: implement issues #4-#10 (every layer) as decided in ADR-0001..0009. Branch `feat/release-0.2.0`, stacked on `docs/release-0.2.0-definition` (PR #11). Delivery: ask-on-risk; one work-unit commit per issue, split into chained PRs when the owner asks to publish. Runner: `pnpm check` (tsc, eslint, vitest, build); focused `pnpm vitest run <path>`.

## Specs

- S1: "Adelante hazlo y luego cuando tengas la pr creada empieza a hacer todo" (implement every piece of release 0.2.0 after PR #11 exists)
- S2 (#4, ADR-0002, ADR-0003): application ports `ICommandBus`, `IQueryBus`, `IEventBus`; handler contracts, one handler per command or query type, any number per event type; `ApplicationException` with literal `code` as `static readonly CODE` and optional `cause`. Settle who publishes recorded events after save.
- S3 (#5, ADR-0002): in-memory command, query and event buses, no framework, one process.
- S4 (#6, ADR-0004): in-memory `Criteria` evaluator (every operator in `FILTER_OPERATORS`, sorts, pagination, returns `PaginatedResult`); in-memory `IWriteRepository` with `version` optimistic locking; in-memory `IReadRepository` with `findByCriteria`.
- S5 (#7, ADR-0005, ADR-0006): exception -> RFC 9457 Problem Details with `code` extension; per-context code -> status registry; kit `Invalid*Exception` and `FieldIsRequiredException` -> 400; unregistered -> 500.
- S6 (#8, ADR-0007): Standard Schema v1 input validation, vendored types, sync and async, failure -> 400 Problem Details with every field path and message.
- S7 (#9, ADR-0008): `filter[<field>][<operator>]=<value>`, `sort=-a,b`, `page`, `pageSize`; presentation builds, transport parses and checks with `FilterFieldRegistry`; unknown field or disallowed operator -> 400. Settle `in` lists and non-string values.
- S8 (#10, ADR-0009): Problem Details client (typed error with `code` and per-field errors), pagination view model (items, total, page, pageSize, hasNext), request state (idle, loading, success, error).

## Tasks

| ID | S# | Issue | Route | Status | Commit |
|----|----|-------|-------|--------|--------|
| T1 | S2 | #4 | inline | done | `a18b9ab` |
| T2 | S3 | #5 | inline | done | `1d817a2` |
| T3 | S4 | #6 | inline | done | `fa5a8cb` |
| T4 | S5 | #7 | inline | done | `b7ad35e` |
| T5 | S6 | #8 | inline | done | `ba34cce` |
| T6 | S7 | #9 | inline | done | `ae728ff` |
| T7 | S8 | #10 | inline | done | `447bbe3` |

## Log

- L1 (2026-12-14, owner, verbatim): "Adelante hazlo y luego cuando tengas la pr creada empieza a hacer todo"
- L2: Route inline for every task: no writer trigger (units depend on T1; layer index files are shared).
- L3: T1 settled who publishes events: the write repository publishes peekDomainEvents() on IEventBus after storing, then clears them (ADR-0002 updated). VersionConflictException added to domain (transport cannot import infrastructure), registered as 409 (ADR-0006 updated).
- L4: T6 settled ADR-0008 open points: `in` repeats the key; values typed through optional fieldTypes; null not expressible; pagination defaults (ADR-0008 updated). Contract tests in tests/contracts keep presentation and transport in step.
- L5: Evidence: RED observed before each task (missing modules); `pnpm check` green at 447bbe3: 32 files, 242 tests, typecheck, lint, build. Risk: none (additive exports only).
- L6: RDD on. `gentle-ai review assess --base-ref a55c5c0 --committed-only --untracked-scope=exclude`: risk medium (executable_change), review_due false, reason under_budget; boundary stays a55c5c0 (pending).
- L7: Next: owner decides how to publish (push, chained PRs per issue or one PR).