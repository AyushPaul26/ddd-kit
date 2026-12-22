# Circuit breaker (issue #37)

Piece 1 of the *Resilience and observability* milestone ([ADR-0017](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)). Issue: https://github.com/JSisques/ddd-kit/issues/37. Depends on #17 and #33 (both closed; #33 shipped `RetryPolicy` in `src/infrastructure/messaging/retry-policy.ts`).

## Specs

- S1 (issue #37, verbatim): "A state machine: closed, open, half-open."
- S2 (issue #37, verbatim): "A failure threshold, a window and a cool-down, with an injectable clock."
- S3 (issue #37, verbatim): "It combines with the retry policy."
- S4 (ADR-0017 decision table, verbatim): "Circuit breaker | A state machine (closed, open, half-open) with a failure threshold, a window and a cool-down. It wraps any external call and combines with the `RetryPolicy` of [ADR-0016](0016-integration-events-travel-through-an-outbox-and-an-inbox.md)"

## Design notes (orchestrator decisions; no document pins these)

- Module: `src/infrastructure/resilience/circuit-breaker.ts` (infrastructure layer; composes with infrastructure `RetryPolicy`, may import domain+application only per `tests/architecture/layers.spec.ts`).
- Export: `export class CircuitBreaker` (plus `ICircuitBreakerOptions`-style interface following the `IRetryPolicyOptions` naming in `src/infrastructure/messaging/retry-policy.ts`). JSDoc on every export citing ADR-0017, mirroring the retry-policy doc style.
- Config: constructor options — failure threshold (count), window (ms over which failures count), cool-down (ms the breaker stays open), and an injectable `clock: IClock` (`src/application/clock/clock.ts`, `now(): Date`). Never call `Date.now()` directly; use `clock.now().getTime()` (pattern: `src/infrastructure/cache/in-memory-cache.ts`).
- Semantics (worker may refine details but must document and test them):
  - `execute<T>(work: () => Promise<T>)`: runs the call; a rejection counts as a failure.
  - closed → open when failures inside the window reach the threshold; failures older than the window no longer count.
  - open → half-open after the cool-down elapses (checked lazily on call, no timers): one probe allowed.
  - half-open: probe success → closed (state reset); probe failure → open again (cool-down restarts).
  - open state: calls rejected by throwing a dedicated error (follow the typed-exception convention `*.exception.ts` if the repo uses one for this; otherwise a documented `Error` subclass exported from the module).
  - Combination with retry (S3): provide the composition point — e.g. the breaker's `execute` wraps a work callback that internally uses `RetryPolicy.execute` (composition example exists in `src/infrastructure/messaging/outbox-relay.ts`); a spec must demonstrate breaker + retry together (each retry attempt's failure counted per the window rules, probe only after retries exhausted — worker's documented choice).
- Barrel: add `export * from './resilience/circuit-breaker.js';` to `src/infrastructure/index.ts` (keep sorted). No `package.json` change (`./infrastructure` subpath already exists).
- Tests: collocated `circuit-breaker.spec.ts`, no fake timers (repo has none); use an advanceable fake clock local to the spec (pattern: `src/infrastructure/cache/in-memory-cache.spec.ts` / `fixed-clock.spec.ts` conventions; see cache-port-39 notes for the local advanceable fake approach). Cover: threshold trip, window expiry of old failures, half-open probe success/failure, open rejection, cool-down boundary, retry composition, injectable clock usage, option validation errors.
- CHANGELOG: release-please generated; do not edit manually (docs/operations/release-and-publish.md:44).

## Tasks

- T1 (S1–S4): `CircuitBreaker` with closed/open/half-open state machine, failure threshold + window + cool-down, injectable `IClock`, retry composition demonstrated in specs, collocated specs, barrel export. Route: gentle-ai-worker. Commit: `feat(infrastructure): add the circuit breaker (#37)` on branch feat/circuit-breaker-37.

Risk: none — additive module; only new files plus one additive barrel export; behavior pinned by new specs.

## Log

- L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/37"
- L2 (orchestrator): design notes above (infrastructure/resilience location, IClock injection, lazy half-open transition, dedicated rejection error, retry-composition spec). Issue #37 and ADR-0017 rows quoted verbatim in S1–S4; no other requirements added.
- L3 (writer, task mxxr73bp-2-q6ok): completed. RED: `pnpm vitest run src/infrastructure/resilience/circuit-breaker.spec.ts` → exit 1, `Cannot find module './circuit-breaker.js'`. GREEN: same command → 16/16 passed. `pnpm check` → exit 0 (90 files / 873 tests, tsc + eslint clean). Worker-called decisions: breaker counts one failure per `execute` (wraps whole RetryPolicy.execute; documented + 2 specs); success does not clear the sliding failure window; probe allowed at exactly `elapsed >= cooldownMs`; concurrent calls during an in-flight probe rejected with `CircuitOpenException` (single probe); `CircuitOpenException` extends `ApplicationException` (CODE `CIRCUIT_OPEN`) and lives in circuit-breaker.ts (edit-surface constraint). Orchestrator spot check: focused vitest re-run → 16/16 passed.
- L4 (orchestrator): work-unit commit 85dce98 on feat/circuit-breaker-37 (482 authored lines; slice boundary slightly past the ~400-line guideline, single cohesive unit). Delivery shape (push/PR) is the user's decision.
- L5 (native review, lineage review-cb60212b4b706b9f, issue #88): run after the merge on `856d9e4` (base `b6dc0b0`), whose tree is the one of fc6c3f9 (PR #89) on `main`. 3 reviewers: resilience, reliability, readability. First outcome `correction_required`, with 6 findings on 2 defects that all three lenses raised: (1) failures were stamped, and the cool-down started, at the call's admission instead of its settlement, so slow failures could open the breaker with the cool-down already elapsed or never reach the threshold; (2) a call admitted while closed that settled during a half-open probe decided the transition and released the probe guard. Corrected test-first in 955134f (187 changed lines, 7 new tests, 5 of them red on the old code), checked by an independent verifier, then approved and acknowledged. Non-blocking findings tracked apart: #136 (`CircuitOpenException` message while a probe is in flight) and #137 (document that wrapped work needs a timeout).
