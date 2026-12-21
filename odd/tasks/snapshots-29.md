# Add snapshots to the event-sourced repository (issue #29)

Piece 5 of the *Persistence and event sourcing* milestone (ADR-0015): an `ISnapshotStore` port with an in-memory implementation, a snapshot policy (for example every N events), and an `EventSourcedRepository` that loads from the latest snapshot and replays only the events after it.
Branch: `feat/snapshots-29`. Route: T1 one delegated writer (single unit of behavior); parent verifies, commits.

## Specs

S1 (issue JSisques/ddd-kit#29, verbatim):

> - An `ISnapshotStore` port with an in-memory implementation.

S2 (issue #29, verbatim):

> - A snapshot policy, for example every N events.

S3 (issue #29, verbatim):

> - The repository loads from the latest snapshot and replays only the events after it.

S4 (ADR-0015 `docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md`, verbatim):

> | Snapshots | An `ISnapshotStore` port and a snapshot policy (for example every N events). The repository loads from the latest snapshot and replays only the events after it |

## Design (to be confirmed by the writer against ADR-0015 and the current tree)

Evidence gathered by the parent (spot-check level):

- `EventSourcedRepository` (`src/infrastructure/persistence/event-sourced-repository.ts`): `findById` reads the whole stream (`read(stream, 0)`) and rehydrates; `save` appends `peekDomainEvents()` with expected version `version - events.length`, then clears.
- `IEventStore` port lives in `src/domain/events/event-store.ts` (`read(stream, fromVersion)` is inclusive, `0` returns the whole stream); `InMemoryEventStore` in `src/infrastructure/persistence/`.
- `EventSourcedAggregateRoot` (`src/domain/aggregate-root/`): `apply` bumps the version per recorded event; `rehydrate(events)` replays without recording.
- Exports: infrastructure barrel `src/infrastructure/index.ts` and root `src/index.ts`; specs colocated as `*.spec.ts` (vitest); architecture test `tests/architecture/layers.spec.ts`.

Open points for the writer (decide from ADR-0015 and existing conventions, then record the decision in `## Log`):

- Snapshot port shape and location (e.g. `ISnapshotStore` with `load(stream)` and `save(snapshot)`; `src/domain/events/` next to `event-store.ts`); snapshot payload (aggregate id, version, serialized state, timestamp) and how the aggregate serializes/deserializes its state (a hook on `EventSourcedAggregateRoot` or options-provided codec) without leaking infrastructure into the domain.
- Policy shape (e.g. `SnapshotPolicy` with `shouldSnapshot(eventsSinceLastSnapshot)`, plus an every-N-events implementation); default when the repository is configured without snapshots (behavior must stay exactly as today).
- When the repository takes the snapshot (after a successful `append` in `save`), what it stores, and how `findById` combines snapshot state + `read(stream, snapshot.version + 1)` replay (mind that `read` is inclusive).
- Barrel exports and doc updates consistent with the previous pieces (#27, #28).

## Tasks

- T1 (S1-S4): implement the `ISnapshotStore` port, the in-memory implementation, the snapshot policy, wire `EventSourcedRepository` to load from the latest snapshot and replay only later events (and take snapshots per policy), unit tests for all of it, barrel exports and docs. Route: delegated writer. Commit: the piece's single work-unit commit on `feat/snapshots-29` (hash recorded in the Engram mirror).
- T2 (L5, findings R3-snapshot-failure-after-commit + R3-snapshot-takenat-clock): a snapshot failure (throwing `serialize`, snapshot-store load or save) must not reject an already-committed `save()`; `takenAt` must come from the injected `IClock` port instead of `new Date()`. Tests for both. Route: delegated writer. Commit: fix commit on `feat/snapshots-29` (hash recorded in the Engram mirror).

## Log

- L1 (user request, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/29"
- L2 (writer): decisions on the open points (see design notes above and the code): `ISnapshotStore` + `ISnapshot { stream, version, state, takenAt }` port in `src/domain/events/snapshot-store.ts`; `ISnapshotPolicy` + `EveryNEventsSnapshotPolicy` (n >= 1 guard); `InMemorySnapshotStore`; grouped optional `snapshot: { store, policy, serialize, restore }` repository option (no partial config, state opaque to the domain); additive `restoreVersion(version)` on `EventSourcedAggregateRoot`; snapshot after successful append with `eventsSinceLastSnapshot = version - (latest?.version ?? 0)`; `takenAt` stamped in the repository; replay from `snapshot.version + 1` (inclusive read); barrels and docs per #27/#28 precedent.
- L3 (parent): approved writer's Option A edit-surface additions (`src/domain/index.ts` + 5 docs files), verified against commit `3064b34` (#27) with `git show --stat`.

## Verification

- Writer RED: `npx vitest run` on the 3 snapshot specs → 3 failed, module-not-found for the new modules, before any implementation.
- Writer GREEN: focused run → 32 tests passed; PRESERVE: the 5 existing repository/event-store/aggregate tests pass untouched.
- Parent spot check: `pnpm test`: 62 files, 648 tests passed, exit 0.
- Writer full validation: `pnpm typecheck` exit 0; `pnpm lint` (`--max-warnings=0`) exit 0 (after renaming `AggregateSnapshot` → `ISnapshot` per the I-prefix convention); `pnpm test` exit 0; `npx vitest run tests/architecture/layers.spec.ts`: 15 passed.
- Risk: none — additive ports, optional repository option, additive `restoreVersion`; without the `snapshot` option the repository behaves exactly as before, pinned by untouched existing tests.
- L2 (writer, decisions on the `## Design` open points; parent approved the derived set and design, Option A):
  - **Snapshot port shape and location**: `ISnapshotStore` with `load(stream)` (latest wins; `save`
    replaces the stream's snapshot) and `save(snapshot)`, in
    `src/domain/events/snapshot-store.ts` next to `event-store.ts`, exported through the domain
    barrel (the #27 precedent line). Payload `ISnapshot { stream, version, state: unknown,
    takenAt: Date }`.
  - **State serialization, without leaking infrastructure into the domain**: a grouped repository
    option `snapshot?: { store, policy, serialize(aggregate), restore(aggregate, state) }`
    (`ISnapshotOptions`) instead of a hook on `EventSourcedAggregateRoot`: grouped so no partial
    configuration is possible (no runtime validation), no existing subclass is forced to implement
    anything (a serialize hook would break the unchanged existing suites or need a silent default),
    and the stored state stays opaque (`unknown`) to the domain. One additive domain method was
    still needed: `restoreVersion(version)` on `EventSourcedAggregateRoot`, because `findById` from
    a snapshot with no later events would otherwise leave the version at 0 and cause false
    `VersionConflictException`s on the next save (`rehydrate` only overwrites the version when
    events exist).
  - **Policy shape**: `ISnapshotPolicy.shouldSnapshot(eventsSinceLastSnapshot)` in
    `src/domain/events/snapshot-policy.ts`, with `EveryNEventsSnapshotPolicy(n)` (constructor
    throws unless `n` is an integer >= 1) in `src/infrastructure/persistence/` — ports in the
    domain, implementations in infrastructure, per the kit convention. Default without snapshots:
    the repository option is absent and behavior is byte-identical to today (whole-stream load, no
    snapshots); the existing suites pass unchanged.
  - **When and what `save` stores**: after a successful `append` and `clearDomainEvents`, the
    repository compares `aggregate.version - (latest snapshot version ?? 0)` against the policy and,
    when due, stores `{ stream: storageKey(id), version: aggregate.version,
    state: serialize(aggregate), takenAt: new Date() }`. `takenAt` is stamped in the repository
    (infrastructure may read the clock; the domain never does).
  - **How `findById` combines snapshot + replay**: `load(stream)`; with a snapshot it builds via
    `create(id)`, `restore`s the state, `restoreVersion(snapshot.version)`, then replays
    `read(stream, snapshot.version + 1)` — `read` is inclusive, so `+ 1` skips the events the
    snapshot already contains. Without a snapshot (or the option) it reads the whole stream from 0.
  - **Barrels and docs**: additive lines in `src/domain/index.ts` and `src/infrastructure/index.ts`
    (`src/index.ts` needed no change: it re-exports the domain barrel); docs synced per the #27/#28
    style — feature README (use-case bullet, C4 mermaid nodes, component table rows,
    planned-vs-shipped moved to shipped, see-also), glossary `Snapshot` entry, c4-containers domain
    and infrastructure rows, `docs/README.md` feature row, `data.md` new `Snapshots` section and
    retention sentence.
- L4 (parent): work-unit commit `65c3487` on `feat/snapshots-29` closes T1. Slice: 479 authored lines in one commit (past the ~400-line guide); the whole piece is one unit of behavior and one commit, kept as-is; delivery shape decided at publish time.
- L5 (user request, verbatim): "Haz los hallazgos que me has comentado, luego crea pr"
- L6 (writer, T2 findings R3-snapshot-failure-after-commit + R3-snapshot-takenat-clock):
  - **R3-snapshot-failure-after-commit**: the whole `takeSnapshotIfDue` body is wrapped in
    `try/catch` that swallows (does not rethrow) any throw from `serialize`, the snapshot store's
    load or save, documented in the class JSDoc and the method JSDoc. Rationale: the step runs
    after `append` and `clearDomainEvents`, so the save is already committed and a retry could not
    re-append the events; snapshots are a pure optimization, so a snapshot failure must never turn
    a committed save into a reported failure. Pinned by three tests (serialize throws, store load
    throws, store save throws): `save()` resolves, the events stay appended, the buffer stays
    cleared, and no partial snapshot is stored.
  - **R3-snapshot-takenat-clock**: optional `clock?: IClock` added to the grouped `ISnapshotOptions`
    (not to the top-level repository options): the clock feeds only the snapshot stamp, the grouped
    option is "all at once or not at all", and a top-level clock without `snapshot` would be dead
    configuration. It defaults to `SystemClock`, so existing usage keeps working and `SystemClock`
    stays the kit's one place that reads the clock (`takenAt` no longer comes from a raw
    `new Date()`). Pinned by a test asserting `takenAt` equals a `FixedClock` instant's ISO string.

- L7 (writer, follow-up: make swallowed snapshot failures observable via an optional error hook, approved design decision):
  - **`onSnapshotError?: (error: unknown) => void`** added to the grouped `ISnapshotOptions` (same
    grouped-option design as `clock`, so no partial configuration is possible and there is no
    top-level dead configuration). In `takeSnapshotIfDue`'s best-effort catch the hook is called with
    the caught error before it is swallowed; the hook call is itself wrapped in a `try/catch`, so a
    throwing hook never changes `save()`'s resolution and the committed save still succeeds. Class
    and method JSDoc updated to state that failures are reported to `onSnapshotError` when
    configured. No other behavior changed.
  - **Tests** (behavior, through `save()`): (a) throwing `serialize` + `onSnapshotError` collector →
    `save()` resolves, the hook received the exact `Error('cannot serialize')`, events stay appended,
    buffer cleared, no partial snapshot; (b) throwing `onSnapshotError` → `save()` still resolves and
    events stay appended. RED: focused spec 1 failed | 15 passed (`expected [] to have a length of 1`
    — hook never called); GREEN: 16 passed.

- L8 (writer, follow-up to the native review of the `onSnapshotError` hook (`fcd58df`): harden the hook against async rejection):
  - **Async-hook containment**: the hook's return value is captured; if it is a thenable (module-level
    `isThenable` guard), a rejection handler is attached via `then(undefined, () => undefined)` so a
    rejected promise from an async hook is swallowed, while the synchronous `try/catch` stays for sync
    throws. The best-effort guarantee now covers async hooks: a rejecting hook produces no unhandled
    rejection outside `save()` and never rejects the committed save. The public option type
    `(error: unknown) => void` is unchanged (TypeScript already accepts an async hook for a `void`
    return); no other behavior changed. Option, class and `takeSnapshotIfDue` JSDoc updated to state
    the containment covers async hooks too.
  - **Tests** (behavior, through `save()`): (a) rejecting async `onSnapshotError` → `save()` resolves
    and no unhandled rejection is produced (asserted with a process-level `unhandledRejection` listener;
    events stay appended, buffer cleared); (b) a non-rejecting async `onSnapshotError` still receives
    the exact `Error('cannot serialize')`. RED: focused spec 1 failed | 17 passed (`expected
    [ Error: async hook failure ] to have a length of +0 but got 1`); GREEN: 18 passed. Test (b) passes
    pre-fix and pins the delivery path the containment change must preserve.

### T2 verification (advisory findings fix)

- Writer RED: repository spec → 4 failed | 10 passed before implementation (rejections through `takeSnapshotIfDue`; wall-clock `takenAt`). GREEN: 14 passed.
- Parent spot check: `pnpm test`: 62 files, 652 tests passed, exit 0.
- Writer full validation: `pnpm typecheck` exit 0; `pnpm lint` exit 0; `pnpm test` exit 0.
- Risk: none — best-effort snapshot step and optional `clock` on the grouped `snapshot` option (default `SystemClock`); append/clear still throw as before, pinned by the untouched version-conflict test.
