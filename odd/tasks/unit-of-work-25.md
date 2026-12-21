# Add the unit of work port and its command-bus middleware (issue #25)

Piece 1 of the *Persistence and event sourcing* milestone (ADR-0015): an `IUnitOfWork.run(work)` port, an in-memory implementation that discards the changes when the work throws, and a command-bus middleware that runs each command inside the unit of work.
Branch: `feat/unit-of-work-25`. Route: T1–T2 one delegated writer (same surfaces, dependent chain); parent verifies, commits.

## Specs

S1 (issue JSisques/ddd-kit#25, verbatim):

> - `IUnitOfWork.run(work)` and an in-memory implementation that discards the changes when the work throws.

S2 (issue #25, verbatim):

> - A command-bus middleware that runs each command inside the unit of work.

S3 (ADR-0015 `docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md`, verbatim):

> | Unit of work | An `IUnitOfWork.run(work)` port and a command-bus middleware that wraps each command in it. The aggregate and its outbox entries are stored in one transaction |

> Each port ships with an in-memory implementation.

S4 (ADR-0014 `docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md`, verbatim):

> The kit owns its buses (ADR-0002), so every cross-cutting concern hooks in through middleware instead: the unit of work, the inbox, logging and metrics.

## Design (decided in this document)

- Port `IUnitOfWork` in the application layer (`src/application/persistence/unit-of-work.ts`): `run<T>(work: () => T | Promise<T>): Promise<T>`. Only `run` is on the port: later pieces (outbox, repositories) hook in through the in-memory adapter or by extending the port in their own issue; this piece ships exactly what the issue names.
- `InMemoryUnitOfWork` in `src/infrastructure/persistence/in-memory-unit-of-work.ts`, for tests and prototypes (same spirit as the in-memory buses and repositories):
  - `registerChange(commit: () => void): void` adds a change to the transaction the current `run` is executing. Registering outside any running work throws `UnitOfWorkNotActiveException` (same exceptions pattern as `src/infrastructure/buses/handler-not-found.exception.ts`); a silent no-op would hide a wiring bug.
  - `run(work)` opens a transaction scope (a stack, so nested runs each get their own scope), awaits `work`, then runs the changes registered in that scope in registration order. When `work` throws, the scope's changes are discarded (no commit runs) and the error is rethrown unchanged. A commit that itself throws propagates after the changes already committed in that scope.
  - Documented limitation: one process, nothing survives a restart; the real "aggregate and its outbox entries in one transaction" adapter ships with the event store (0.4.0, ADR-0015).
- `UnitOfWorkCommandBusMiddleware` in `src/infrastructure/persistence/unit-of-work-middleware.ts` implements `IBusMiddleware<Command<unknown>, unknown>` (`src/application/middleware/bus-middleware.ts`): `handle(message, next)` returns `unitOfWork.run(next)`, so the handler runs inside the unit of work and any change the handler registered is committed or discarded with the command. Composition root usage: `bus.use(new UnitOfWorkCommandBusMiddleware(uow))`. The middleware never calls `next` twice (ADR-0014 preserved); buses are untouched.
- Exports added to `src/index.ts` following the existing per-layer export pattern.
- Docs: extend the persistence/unit-of-work mention in the architecture docs that describe the infrastructure layer, following the pattern the execution-context piece used (`docs/`), and the glossary if one exists.

## Tasks

- T1 (S1, S3): `IUnitOfWork` port, `InMemoryUnitOfWork`, `UnitOfWorkNotActiveException`, co-located `in-memory-unit-of-work.spec.ts`. Commit: the piece's work-unit commit (hash recorded in the Engram mirror; git log on `feat/unit-of-work-25`).
- T2 (S2, S4): `UnitOfWorkCommandBusMiddleware`, co-located `unit-of-work-middleware.spec.ts` (end to end through `InMemoryCommandBus`), exports, docs. Commit: the same work-unit commit (repo convention: one commit per piece).

## Log

L1 (user request, verbatim): "Tenemos que hacer este issue https://github.com/JSisques/ddd-kit/issues/25"

L2 (evidence): writer RED→GREEN per task (T1 8 tests, T2 3 tests); spot check `pnpm vitest run` on both new specs 11/11 green; writer full `pnpm check` exit 0 (616/616, typecheck, eslint --max-warnings=0, build). Interpretive choice pinned by a test: a throwing commit fails fast (remaining changes in the scope do not run; already-committed stay committed). Risk: none (additive port, new files, additive barrel exports; buses and existing behavior untouched, PRESERVE test included).

Issue #25 body (verbatim): "Piece 1 of the *Persistence and event sourcing* milestone (ADR-0015). What: `IUnitOfWork.run(work)` and an in-memory implementation that discards the changes when the work throws. A command-bus middleware that runs each command inside the unit of work. Depends on: #23" (#23 is closed and merged in `main` as be48ac7/#60.)