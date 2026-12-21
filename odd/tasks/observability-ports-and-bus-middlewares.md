# Feature: Observability ports and bus middlewares (issue #41)

Issue: https://github.com/JSisques/ddd-kit/issues/41 — piece 5 of the *Resilience and observability* milestone (ADR-0018). Dependencies #23 and #24 are closed.

## Specs

- S1: "Minimal `ILogger` and `IMetrics` ports." (issue #41, What)
- S2: "Bus middlewares that record each message's duration, outcome and `correlationId`." (issue #41, What)
- S3: "A console logger and in-memory metrics." (issue #41, What)
- S4: "The kit has no logging or metrics dependency." (ADR-0018, Consequences) — no winston/pino/Prometheus/OTel imports.
- S5: "The middlewares use [ADR-0014]." (ADR-0018, Consequences) — they are `IBusMiddleware`s run by the in-memory command, query and event buses in registration order; `correlationId` comes from the execution context carried by the buses.

## Tasks

- T1 (S1, S4): `ILogger` and `IMetrics` ports in `src/application/observability/`, following the existing port conventions (e.g. `src/application/cache/cache.ts`); export from the right layer index/subpath. Route: gentle-ai-worker. Commit: `feat(observability): add the logger and metrics ports and their bus middlewares` on branch feat/observability-ports-and-middlewares (single work unit T1–T4; final hash recorded by the orchestrator in the mirror; the in-file hash is self-referential and omitted to avoid amend churn).
- T2 (S2, S5): Bus middleware(s) that measure each message's duration and outcome and record `correlationId` through the ports; registered like existing bus middlewares (ADR-0014). Route: gentle-ai-worker (same writer as T1, same behavior unit). Commit: same as T1.
- T3 (S3): Console logger and in-memory metrics implementations in `src/infrastructure/`, following `src/infrastructure/cache` conventions; exported from `src/infrastructure/index.ts`. Route: gentle-ai-worker (same writer). Commit: same as T1.
- T4: Tests for ports' contracts, middleware behavior (duration, outcome, correlationId) and both implementations, following the existing test conventions (colocated `*.spec.ts` or `tests/`), plus `pnpm test` and lint green. Route: gentle-ai-worker (same writer). Commit: same as T1.

## Log

- L1 (user): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/41"
- L2 (evidence): Branch `feat/observability-ports-and-middlewares` created from `main` (0e8cbea). #23 and #24 confirmed CLOSED.
- L3 (writer, task mxxm2hyo-1-0yw1): completed, S1–S5 covered. RED: `pnpm vitest run src/infrastructure/observability` → 3 files failed (`Cannot find module`); `pnpm typecheck` → 7× TS2307 (T1 ports are type-only: typecheck failure is their RED, stated exception). GREEN: same vitest → 3 files / 20 tests passed. Full: `pnpm test` → 78 files / 788 tests passed; `pnpm typecheck` exit 0; `pnpm lint` (`eslint . --max-warnings=0`) exit 0. Middleware placed in `src/infrastructure/observability/` following the existing convention for bus middleware implementations (`unit-of-work-middleware.ts`, `duplicate-drop-middleware.ts`); no new dependencies; index edits additive only. Risk: none (additive exports and new files only). Orchestrator spot check: focused vitest re-run → 20/20 passed; `git status` shows only the intended files.