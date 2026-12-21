# Timeout through AbortSignal (issue #38)

Piece 2 of the *Resilience and observability* milestone ([ADR-0017](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)). Issue: https://github.com/JSisques/ddd-kit/issues/38. Depends on #37 (closed; `CircuitBreaker` shipped in `src/infrastructure/resilience/circuit-breaker.ts`, commit fc6c3f9).

## Specs

- S1 (issue #38, verbatim): "Cuts a call that exceeds its time through an `AbortSignal`."
- S2 (issue #38, verbatim): "The timeout counts as a failure for the circuit breaker."
- S3 (ADR-0017 decision table, verbatim): "Timeout | Cuts a slow call through an `AbortSignal`, so the breaker counts it as a failure"

## Design notes (orchestrator decisions; no document pins these)

- Module: `src/infrastructure/resilience/timeout.ts` (infrastructure layer; architecture guard `tests/architecture/layers.spec.ts` allows domain+application imports only, same as circuit-breaker).
- Export: a timeout wrapper following the resilience conventions of `src/infrastructure/resilience/circuit-breaker.ts` (JSDoc citing ADR-0017 on every export; all-`readonly` options interface with per-field JSDoc; dedicated exception following `CircuitOpenException` pattern — extends `ApplicationException`, `static readonly CODE`). API shape is the worker's documented choice (e.g. `withTimeout(work: (signal: AbortSignal) => Promise<T>, options)` or a class with `execute`), but it must accept work that receives the `AbortSignal`.
- Semantics (worker may refine details but must document and test them):
  - The call receives an `AbortSignal`; when `timeoutMs` elapses before the call settles, the signal is aborted and the returned promise rejects with the dedicated timeout error (the underlying call is not cancellable by the kit itself — document that the caller's work may honor the signal).
  - Option validation follows the repo pattern (`"Timeout requires ..."` plain `Error` messages, validated in the entry point; cf. `validateCircuitBreakerOptions` in circuit-breaker.ts and `validateRetryPolicyOptions` in retry-policy.ts:83).
  - S2: composition with the breaker must be demonstrated in a spec — e.g. `breaker.execute(() => timeout.execute(work))` so a timed-out call is counted as a breaker failure (the breaker counts one failure per `execute`, per its own JSDoc and L3 notes of odd/tasks/circuit-breaker-37.md). Also document how it composes with `RetryPolicy` (worker's choice: per-attempt vs whole-chain cap; pin with one spec).
  - Consider an optional external `signal` option (compose caller abort with the timeout) only if it stays cheap; do not expand scope beyond the issue.
- Timing/testability: no fake timers in this repo (repo convention). Use short real durations (e.g. 10–20 ms) in specs, or an injectable timer/sleep function following `IRetryPolicyOptions.sleep` (`src/infrastructure/messaging/retry-policy.ts:12`) — worker's documented choice. Never leave the spec dependent on wall-clock precision beyond loose upper bounds.
- Cleanup: the abort timer must not keep the event loop alive after settlement (clear it); cover with a spec asserting no dangling timer behavior only if trivially testable — otherwise document.
- Barrel: add `export * from './resilience/timeout.js';` to `src/infrastructure/index.ts` (keep alphabetical; current resilience line at index.ts:36). No `package.json` change.
- CHANGELOG: release-please generated; do not edit manually (docs/operations/release-and-publish.md:44).

## Tasks

- T1 (S1–S3): timeout wrapper cutting slow calls via `AbortSignal`, breaker-counts-timeout composition demonstrated in specs, dedicated timeout exception, option validation, collocated specs, barrel export. Route: gentle-ai-worker. Commit: `feat(infrastructure): add the timeout through AbortSignal (#38)` on branch feat/timeout-38.

Risk: none — additive module; only new files plus one additive barrel export; behavior pinned by new specs.

## Log

- L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/38"
- L2 (orchestrator): design notes above (infrastructure/resilience location, AbortSignal work signature, breaker composition spec, real-timer or injectable-sleep testing). Issue #38 and ADR-0017 rows quoted verbatim in S1–S3; no other requirements added.
- L3 (worker → orchestrator): T1 implemented, covers S1–S3. `Timeout` class with `execute(work)` mirroring the `CircuitBreaker` convention; dedicated `TimeoutException` (CODE 'TIMEOUT'); repo-pattern option validation; optional external `signal` composed via `AbortSignal.any` (design-note allowance); RetryPolicy composition pinned per-attempt (`retryPolicy.execute(() => timeout.execute(work))`); timer cleanup documented, not spec-asserted (no fake timers). RED observed: module-not-found, then a real race bug fixed by rejecting before aborting. GREEN: focused spec 11/11; `pnpm check`: exit 0, 884/884 tests (91 files). Orchestrator spot check: `pnpm vitest run src/infrastructure/resilience/timeout.spec.ts`: 11 passed.
- L4 (orchestrator): work-unit commit `7e4a278` on feat/timeout-38 (282 authored lines, 3 files). Risk: none (additive module; additive barrel line). (infrastructure/resilience location, AbortSignal work signature, breaker composition spec, real-timer or injectable-sleep testing). Issue #38 and ADR-0017 rows quoted verbatim in S1–S3; no other requirements added.