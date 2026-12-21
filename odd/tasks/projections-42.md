# Add projections that rebuild from the global stream (issue #42)

Piece 1 of the *Projections and sagas* milestone (ADR-0019): an `IProjection` contract that consumes events and updates a read model, with its checkpoint stored as a position of `readAll`; rebuilding clears the read model and reads from position 0.
Branch: `feat/projections-42`. Route: T1 one delegated writer (single unit of behavior); parent verifies and commits.

## Specs

S1 (issue JSisques/ddd-kit#42, verbatim):

> - An `IProjection` contract that consumes events and updates a read model.

S2 (issue #42, verbatim):

> - A checkpoint stored as a position of `readAll`.

S3 (issue #42, verbatim):

> - Rebuilding clears the read model and reads from position 0.

S4 (ADR-0019 `docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md`, verbatim):

> | Projections | An `IProjection` contract consumes events and updates a read model. Its checkpoint is a position of `readAll` ([ADR-0015](0015-persistence-unit-of-work-event-store-and-snapshots.md)); rebuilding means clearing the read model and reading from position 0 |

## Design (to be confirmed by the writer against ADR-0019 and the current tree)

Evidence gathered by the parent (spot-check level):

- The event store port already exists: `IEventStore` and `IStoredEvent { event, position }` in `src/domain/events/event-store.ts`, with `readAll(fromPosition: number): IStoredEvent[]` (issue #27 merged).
- In-memory adapter: `src/infrastructure/persistence/in-memory-event-store.ts`.
- Issue labels: `application` + `infrastructure`, so the contract likely lives in `src/application/` (next to ports there, e.g. `src/application/persistence/` or a new folder) and any runner/adapter in `src/infrastructure/`; decide from `tests/architecture/layers.spec.ts` and existing conventions.
- Feature-doc conventions: see `odd/tasks/event-store-27.md` (colocated `*.spec.ts`, vitest, barrel exports through the affected `index.ts`).

Open points for the writer (decide from ADR-0019, ADR-0015 and existing conventions, then record the decision in `## Log`):

- `IProjection` shape: name of the consume method (e.g. `handle(event: DomainEvent)` or `project(events: IStoredEvent[])`), and how the read model is represented (generic type parameter vs. projection-owned storage).
- Checkpoint semantics: after processing a batch, the checkpoint is the highest `position` consumed; the runner advances it per batch, so an interrupted run resumes from the last checkpoint.
- Where the checkpoint is stored (projection-owned vs. a runner holding it) and how `rebuild()` clears the read model and starts from position 0.
- Whether an in-memory/infrastructure runner (`ProjectionRunner` or similar) is part of this piece, or only the contract; the issue lists only the contract, checkpoint and rebuild, so keep the surface minimal.
- Export through the relevant `index.ts` barrel(s).

## Tasks

- T1 (S1-S4): implement the `IProjection` contract with checkpoint-as-position and rebuild semantics, tests (unit specs colocated) and barrel exports. Route: delegated writer. Commit: the piece's single work-unit commit on `feat/projections-42` (hash recorded in the Engram mirror).

## Log

- L1 (user request, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/42"
- L2 (writer): decisions on the open points. Location: `IProjection` in `src/application/projections/projection.ts` — the issue is labeled `application`, and the application barrel already hosts the ports (`ICache`, `IUnitOfWork`); the domain layer was not an allowed edit surface (the ADR-0015 core-port placement taken by `IEventStore` is already merged). Shape: `project(events: readonly IStoredEvent[]): void` takes the batch in the global order of `readAll`, so the checkpoint advances per batch and an interrupted run resumes from the last checkpoint; the checkpoint is the `readonly checkpoint: number` property, the highest position consumed (`0` when nothing was consumed or after a rebuild); the read model is projection-owned (no generic type parameter — the contract does not expose the read model, each implementation owns it). Checkpoint storage: projection-owned, exposed by the contract; no runner in this piece (the issue lists only the contract, the checkpoint and the rebuild), so the consume/resume loop belongs to a later piece. `rebuild()` clears the read model and resets the checkpoint to `0`, so the next consumption reads from position 0. Export: through the `src/application/index.ts` barrel; `src/index.ts` untouched — the package root re-exports only the domain layer by design (README `## Layers`, the `src/index.ts` comment, `tests/architecture/layers.spec.ts`), and application ports such as `ICache`/`IUnitOfWork` are not exposed at the root; parity with `IEventStore` (domain barrel → root) for an application port means layer barrel → `./application` subpath. Tests: colocated `src/application/projections/projection.spec.ts` with a reference projection (`CountProjection`) implementing the contract, since the contract is a type and its semantics are verified through a concrete implementation.

## Verification

- Writer RED: `pnpm typecheck` → `src/application/projections/projection.spec.ts(5,34): error TS2307: Cannot find module './projection.js'`, exit 2 (before implementation). The vitest run at that point passed vacuously (4 tests) because the contract is a type-only import erased at runtime; the RED is the typecheck failure.
- Writer GREEN: `pnpm vitest run src/application/projections/projection.spec.ts tests/architecture/layers.spec.ts`: 19 passed (4 projection + 15 architecture), exit 0; `pnpm typecheck`: exit 0.
- Parent decision (L2 follow-up): `README.md` added to the allowed edit surfaces for this piece; one `Projections` row added to the `## Application` Area|Exports table (after Persistence), nothing else in the README touched.
- Re-verification after the README row: `pnpm vitest run src/application/projections/projection.spec.ts tests/architecture/layers.spec.ts`: 19 passed, exit 0; `pnpm typecheck`: exit 0.
- Parent spot check: `npx vitest run src/application/projections/projection.spec.ts tests/architecture/layers.spec.ts`: 19 passed, exit 0; `pnpm lint`: exit 0 (`--max-warnings=0`); `pnpm typecheck`: exit 0.
- Parent full validation: `pnpm test`: 92 files, 888 tests passed, exit 0.
- Risk: none — additive contract, tests, barrel export and README row; no existing command, option or shared code changed.