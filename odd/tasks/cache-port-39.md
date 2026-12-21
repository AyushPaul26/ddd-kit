# Cache port with TTL (issue #39)

Piece 3 of the *Resilience and observability* milestone ([ADR-0017](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)). Issue: https://github.com/JSisques/ddd-kit/issues/39. Depends on #17 (closed).

## Specs

- S1 (issue #39, verbatim): "An `ICache` port with a time to live."
- S2 (issue #39, verbatim): "An in-memory implementation with an injectable clock."
- S3 (ADR-0017 decision table, verbatim): "Cache | An `ICache` port with a time to live and an in-memory implementation"
- S4 (ADR-0017 consequences, verbatim): "Redis or any real cache is an adapter of the application."

## Design notes (orchestrator decisions; no document pins these)

- Port: `src/application/cache/cache.ts`, `export interface ICache`. Conventions follow `src/application/messages/message-publisher.ts` (JSDoc citing ADR-0017) and the layer barrel `src/application/index.ts` (`export * from './cache/cache.js';`, keep sorted).
- Port shape (minimal, framework-free):
  - `get<T>(key: string): T | undefined` — returns undefined for missing or expired keys.
  - `set<T>(key: string, value: T, ttlMilliseconds: number): void` — stores with TTL; non-positive TTL treated as no-op or throws is the worker's call but must be documented and tested.
  - `delete(key: string): void`.
  - Values are opaque (no serialization policy in the port; adapters that need bytes serialize themselves).
- Implementation: `src/infrastructure/cache/in-memory-cache.ts`, `export class InMemoryCache implements ICache`, constructor `(clock: IClock)` — the existing port `src/application/clock/clock.ts` (`IClock.now(): Date`).
- Expiry: lazy — entries are checked (and dropped) on `get`/`delete`; no background sweeping, no timers. Use `clock.now()` only; never `Date.now()`.
- Tests: collocated `*.spec.ts`. `FixedClock` cannot advance time, so the specs define a small local advanceable fake clock inside the spec file (no production change to Clock for this issue). Follow `src/infrastructure/messaging/in-memory-outbox.spec.ts` style: `describe('<ClassName>')`, compile-time conformance assignment (`const cache: ICache = new InMemoryCache(clock)`), fixed dates, no real timers.
- Exports: add to `src/infrastructure/index.ts` barrel. No `package.json` subpath change needed (`./application` and `./infrastructure` already resolve).
- CHANGELOG: release-please generated; do not edit manually (docs/operations/release-and-publish.md:44).

## Tasks

- T1 (S1–S4): `ICache` port + `InMemoryCache` with injectable clock, lazy TTL expiry, collocated specs for both, barrel exports. Route: gentle-ai-worker. Commit: `feat(application): add the cache port and its in-memory implementation (#39)` on branch feat/cache-port-39 (final hash recorded by the orchestrator in the feature doc mirror; the in-file hash is self-referential and omitted to avoid amend churn).

Risk: none — additive port and adapter; only new files plus two additive barrel exports; 13 new tests pin the behavior.

## Log

- L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/39"
- L2 (orchestrator): design notes above (opaque generic values, TTL in milliseconds, lazy expiry, local advanceable fake clock in specs). Issue #39 verbatim content is quoted in S1/S2; no other requirements added.
- L3 (writer, task mxxl7t6j-2-rxuz): completed. RED: `pnpm vitest run src/application/cache src/infrastructure/cache` → FAIL `Cannot find module './in-memory-cache.js'`. GREEN: same command → 2 files, 13/13 tests passed. `pnpm check` (typecheck + lint + vitest + build) → exit 0, 75 files / 768 tests passed. Worker-called decision (delegated in notes): non-positive TTL is a no-op that also drops any previously stored value; entry expired at exactly `storedAt + ttl` (`expiresAt <= now`). Orchestrator spot check: focused vitest re-run → 13/13 passed.