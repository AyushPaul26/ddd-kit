# Add the event store port with append, read and readAll (issue #27)

Piece 3 of the *Persistence and event sourcing* milestone (ADR-0015): an `EventStore` port with optimistic-concurrency `append`, stream `read` and global-order `readAll`, plus an in-memory implementation.
Branch: `feat/event-store-27`. Route: T1 one delegated writer (single unit of behavior); parent verifies, commits.

## Specs

S1 (issue JSisques/ddd-kit#27, verbatim):

> - `append(stream, events, expectedVersion)` throws `VersionConflictException` on a mismatch.

S2 (issue #27, verbatim):

> - `read(stream, fromVersion)` and `readAll(fromPosition)` in one global order.

S3 (issue #27, verbatim):

> - An in-memory implementation.

S4 (ADR-0015 `docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md`, verbatim):

> | Event store | `append(stream, events, expectedVersion)` throws `VersionConflictException` on a mismatch; `read(stream, fromVersion)`; `readAll(fromPosition)` reads every stream in one global order |

## Design (to be confirmed by the writer against ADR-0015 and the current tree)

Evidence gathered by the parent (spot-check level):

- Domain events live in `src/domain/events/` (`DomainEvent`, `IEventMetadata` with `aggregateVersion`); `EventSourcedAggregateRoot` keeps a per-stream `version`.
- Persistence infrastructure lives in `src/infrastructure/persistence/` (`unit-of-work-middleware.ts`, `in-memory-unit-of-work.ts`, `unit-of-work-not-active.exception.ts`), specs colocated as `*.spec.ts` (vitest).
- `src/domain/repositories/` holds repository ports; decide port placement per ADR-0015 and the architecture test (`tests/architecture/layers.spec.ts`).
- Issue #17 (domain event envelope + clock) and #26 (EventSourcedAggregateRoot) are merged and available.

Open points for the writer (decide from ADR-0015 and existing conventions, then record the decision in `## Log`):

- Port name and location (e.g. `EventStorePort` / `EventStore`) and export through the relevant `index.ts` barrel(s).
- `VersionConflictException` location and shape, mirroring `UnitOfWorkNotActiveException`.
- Global order for `readAll(fromPosition)`: a monotonic position assigned by the store (per append batch), returned alongside events.

## Tasks

- T1 (S1-S4): implement the event store port, `VersionConflictException`, the in-memory implementation, unit tests and barrel exports. Route: delegated writer. Commit: the piece's single work-unit commit on `feat/event-store-27` (hash recorded in the Engram mirror).

## Log

- L1 (user request, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/27"

## Verification

- Writer RED: `pnpm vitest run src/infrastructure/persistence/in-memory-event-store.spec.ts` → module-not-found, 0 tests (before implementation); GREEN: 7 passed after.
- Parent spot check: `npx vitest run src/infrastructure/persistence/in-memory-event-store.spec.ts tests/architecture/layers.spec.ts`: 22 passed.
- Parent full validation: `pnpm test`: 59 files, 632 tests passed, exit 0; `pnpm lint`: exit 0 (`--max-warnings=0`); `pnpm typecheck`: exit 0.
- Risk: none — additive port, adapter, tests and additive barrel exports; no existing behavior changed.
- Follow-up (optional, not in scope): expose `IEventStore` from `src/domain/index.ts` for subpath barrel parity, and mention the event store in `VersionConflictException`'s class doc.
- L2 (writer): decisions on the open points. Port: `IEventStore` (+ `IStoredEvent`) in `src/domain/events/event-store.ts`, next to `DomainEvent` (the ADR's ports live in the core; `src/domain/repositories/` was outside the allowed edit surfaces); exported through `src/index.ts` (the domain barrel `src/domain/index.ts` was not an allowed surface, so the `./domain` subpath does not expose it yet). Exception: reuse the existing `VersionConflictException` (`src/domain/repositories/version-conflict.exception.ts`, code `VERSION_CONFLICT`, carries `expectedVersion`/`actualVersion`) instead of a second class with the same name and code, which would collide on the root `export *`; its shape already mirrors `UnitOfWorkNotActiveException` (static `CODE`, typed literal). Global order: the store assigns a monotonic `position` to each appended event (consecutive within one append batch) and returns it per event as `IStoredEvent { event, position }`; `readAll(fromPosition)` filters by position, so the order needs no tie-break. `read(stream, fromVersion)` is inclusive (`aggregateVersion >= fromVersion`); `0` returns the whole stream. Implementation: `InMemoryEventStore` in `src/infrastructure/persistence/`, exported through the infrastructure barrel.