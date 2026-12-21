# Add EventSourcedAggregateRoot with apply and rehydration (issue #26)

Piece 2 of the *Persistence and event sourcing* milestone (ADR-0015): `EventSourcedAggregateRoot` extends `AggregateRoot`; `apply(event)` changes the state and records the event; rehydration replays a history to rebuild the state and the version without recording events.
Branch: `feat/event-sourced-aggregate-26`. Route: T1 one delegated writer (single unit of behavior); parent verifies, commits.

## Specs

S1 (issue JSisques/ddd-kit#26, verbatim):

> - `EventSourcedAggregateRoot` extends `AggregateRoot`.

S2 (issue #26, verbatim):

> - `apply(event)` changes the state and records the event.

S3 (issue #26, verbatim):

> - Rehydration replays a history to rebuild the state and the version, without recording events.

S4 (ADR-0015 `docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md`, verbatim):

> | Event-sourced aggregate | `EventSourcedAggregateRoot` extends `AggregateRoot`: `apply(event)` changes the state and records the event, and rehydration replays the history to rebuild the state and the version |

## Design (decided in this document)

Evidence from the current tree (explorer handoff): `AggregateRoot` (`src/domain/aggregate-root/aggregate-root.ts:12-29`) keeps a `private events: DomainEvent[]`, a `readonly version = 0` constructor property, `protected record(event)`, `peekDomainEvents()` and `clearDomainEvents()`. `DomainEvent` carries its own metadata (`IEventMetadata` with `aggregateVersion`, `occurredAt`), built by the application via `generateEventMetadata`; the domain never reads a clock (`src/domain/events/domain-event.ts:44-56`). The architecture test enforces `ALLOWED.domain = []` (`tests/architecture/layers.spec.ts:15-21`).

- `EventSourcedAggregateRoot<TId>` in `src/domain/aggregate-root/event-sourced-aggregate-root.ts`, extending `AggregateRoot<TId>`, abstract.
- Subclass hook `protected abstract handleChange(event: DomainEvent): void`: the business rule that changes state for one event. Recording and versioning are owned by the base of this hierarchy, never repeated in subclasses.
- `apply(event: DomainEvent): void` (public): calls `handleChange(event)` first, then `record(event)` (inherited), then `this.setVersion(this.version + 1)`. If `handleChange` throws, nothing is recorded and the version is untouched (state change and recording succeed or fail together from the caller's view).
- Version mutation: add `protected setVersion(version: number): void` to `AggregateRoot` (`src/domain/aggregate-root/aggregate-root.ts`). Additive only: the public `version` field, `record`, `peekDomainEvents` and `clearDomainEvents` keep their exact behavior; a PRESERVE differential test pins that. A subclass cannot mutate a `readonly` constructor property otherwise.
- `rehydrate(events: readonly DomainEvent[]): void` (public): replays `handleChange` for each event in order without recording (the event buffer stays empty; `peekDomainEvents()` returns `[]`), then sets the version to the last event's `metadata.aggregateVersion` (empty history leaves the version at `0`). No event is ever recorded during rehydration (S3).
- No clock, no metadata construction, no cross-layer imports anywhere in this piece (`ALLOWED.domain = []`); events arrive already built.
- Exports: one new line in the flat barrel `src/domain/index.ts` (existing per-file pattern).
- Docs: update `docs/features/aggregates-and-events/README.md` (lines ~133-134 say the event-sourced aggregate is "not in the code yet"), following the doc pattern the unit-of-work piece used.

Risk: none (new abstract class + one additive `protected` member on `AggregateRoot`; no existing behavior changes — pinned by the PRESERVE differential test; additive barrel export; domain gains no imports).

## Tasks

- T1 (S1, S2, S3, S4): `EventSourcedAggregateRoot` + `setVersion` on the base + co-located `event-sourced-aggregate-root.spec.ts` (test double aggregate; apply changes state, records, bumps version; `handleChange` throwing records nothing; rehydration rebuilds state and version from `metadata.aggregateVersion`, records nothing; empty history; PRESERVE differential for the base). Exports, docs. Commit: the piece's single work-unit commit on `feat/event-sourced-aggregate-26` (repo convention: one commit per piece; hash recorded in the Engram mirror).

## Log

L1 (user request, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/26"

L2 (evidence): dependencies #16 and #17 closed and merged in `main`; branch cut from `origin/main` (5da8864). Issue body also says "Depends on: #16, #17".

L3 (evidence): writer RED observed first (module not found, existing base spec 10/10 still green), GREEN 19/19 in `src/domain/aggregate-root`; PRESERVE: 2 differential tests pin base behavior after the additive `setVersion`; full `pnpm check` exit 0 (625/625 tests, typecheck, eslint --max-warnings=0, build); parent spot check re-ran `pnpm vitest run src/domain/aggregate-root`: 19/19 green. Writer flagged the `setVersion` scoped cast on the `readonly version` property as review focus; runtime behavior pinned by tests. Risk: none (additive; PRESERVE test included). Commit: see Engram mirror odd/event-sourced-aggregate-26/tasks and `git log feat/event-sourced-aggregate-26`.