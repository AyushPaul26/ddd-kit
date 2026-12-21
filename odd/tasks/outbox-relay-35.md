# Outbox and its relay (issue #35)

Piece 6 of the *Reliable messaging* milestone (ADR-0016, `docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md`).
Issue: https://github.com/JSisques/ddd-kit/issues/35 — depends on #25, #30, #32, #33, #34 (all merged in `main`).

## Specs

User request verbatim (issue #35 body):

> Piece 6 of the *Reliable messaging* milestone (ADR-0016).
>
> ## What
>
> - An `IOutbox` port written inside the unit of work, with an in-memory implementation.
> - An `OutboxRelay` that reads pending entries, publishes them and marks them sent, at least once.
> - Failed publications are retried with the retry policy and end in the dead letter queue.

- S1 (issue #35): "An `IOutbox` port written inside the unit of work, with an in-memory implementation."
- S2 (issue #35): "An `OutboxRelay` that reads pending entries, publishes them and marks them sent, at least once."
- S3 (issue #35): "Failed publications are retried with the retry policy and end in the dead letter queue."
- S4 (ADR-0016, line 15 and Consequences): "Delivery is at least once"; "No failure is swallowed: a message is published, retried, or sent to the dead letter queue."

## Design notes (orchestrator decisions; no document pins these)

- Port lives with the other messaging ports: `src/application/messages/outbox.ts`, exported via `src/application/index.ts`.
- `OutboxEntry` is minimal: `id: string`, `event: IntegrationEvent`, `appendedAt: Date`; pending/sent state lives in the adapter (do not model `sentAt`/`attempts` on the public entry unless needed).
- `IOutbox` behavior (naming left to the writer, behavior fixed): append an event as pending inside the unit of work; read pending entries; mark an entry sent; remove/discard an entry that ended in the dead letter queue (so the relay does not reprocess it forever).
- `InMemoryOutbox` lives in `src/infrastructure/messaging/in-memory-outbox.ts` and hooks into `InMemoryUnitOfWork.registerChange` (`src/infrastructure/persistence/in-memory-unit-of-work.ts:23`) so appends commit atomically with the unit of work and are discarded when the unit throws. It must throw `UnitOfWorkNotActiveException` when appending outside an active unit of work, like the UoW change registration does.
- `OutboxRelay` lives in `src/infrastructure/messaging/outbox-relay.ts`. Constructor: `(outbox, publisher, retryPolicy?, deadLetterQueue?)` with sensible defaults (a default `RetryPolicy`, a default `InMemoryDeadLetterQueue` is NOT required — make dependencies explicit but optional where trivial). `relay()` reads pending entries and, per entry: publish via `retryPolicy.execute(() => publisher.publish(entry.event))`; on success `markSent`; on final failure record an `IDeadLetterMessage` (`{ event, lastError, attempts }`) and discard the entry. `relay()` does not reject on a failed publication — the failure ends in the DLQ (S4).
- Reuse, do not reinvent: `IMessagePublisher` (`src/application/messages/message-publisher.ts:9`), `RetryPolicy.execute` (`src/infrastructure/messaging/retry-policy.ts:69`), `IDeadLetterQueue.record` (`src/application/messages/dead-letter-queue.ts:36`), `IntegrationEvent` (`src/application/events/integration-event.ts:17`).
- Test conventions: vitest, colocated `*.spec.ts`, spec per class, compile-time conformance line (`const outbox: IOutbox = new InMemoryOutbox();`), no real timers (inject `sleep`/`random` in the retry policy like `retry-policy.spec.ts`), no real clock assumptions beyond fixed dates.
- New public files must be re-exported from `src/infrastructure/index.ts` (and `src/application/index.ts` for the port), following the existing `export * from './messaging/<file>.js'` pattern.
- Update `README.md` messaging section only if it lists pieces; do not touch ADRs or ROADMAP (the row already exists).

## Tasks

- T1 (S1, S4): `IOutbox` port + `OutboxEntry` + `InMemoryOutbox` wired to `InMemoryUnitOfWork` (atomic commit, discard on rollback, not-active exception) + collocated spec. Route: writer. Commit: c20199a.
- T2 (S2, S3, S4): `OutboxRelay` (pending → publish with retry → markSent; final failure → DLQ + discard) + collocated spec (retry exhaustion reaches DLQ with correct `attempts` and `lastError`; success path marks sent; failed unit of work leaves nothing pending). Route: writer. Commit: c20199a.
- T3 (S1–S4): re-exports in layer index files; `pnpm check` green. Route: writer. Commit: c20199a (same unit as T1–T2).

Risk: none (purely additive: new port, implementations and re-exports; no shared code changed, no consumer of these contracts exists yet). Slice note: 617 authored lines in one commit — above the ~400-line guideline because the unit is one behavior (port + adapter + relay + their 20 tests) owned by a single writer; kept as one commit deliberately.

## Log

- L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/35"
- L2 (orchestrator decision): no existing document specifies the outbox entry shape or whether `IOutbox` extends `IUnitOfWork`; design notes above fix the minimal shape and UoW composition. No existing outbox/inbox code exists in `src/` (only doc comments referencing #35).
- L3 (writer, T1–T3): implemented `IOutbox` + `OutboxEntry` (`src/application/messages/outbox.ts`), `InMemoryOutbox` (`src/infrastructure/messaging/in-memory-outbox.ts`, hooked to `InMemoryUnitOfWork.registerChange`) and `OutboxRelay` (`src/infrastructure/messaging/outbox-relay.ts`), re-exported from both layer index files. RED observed first: both collocated specs failed with "Cannot find module" before implementation; GREEN 20/20 focused. `pnpm check` green: typecheck OK, lint 0 warnings, vitest 742/742 in 71 files, build OK. Notes: `OutboxEntry` keeps its unprefixed name via an eslint naming-convention waiver (same precedent as `IntegrationEvent`); the relay's optional `deadLetterQueue` propagates the last error and keeps the entry pending when no DLQ is configured, since dropping it would swallow the failure (S4); README has no messaging section enumerating pieces (pieces #67–#72 added none), so it was left untouched per the scope note.
- L4 (writer, docs): updated the docs for the shipped outbox and relay. `docs/glossary.md`: added the Outbox, OutboxEntry and OutboxRelay entries after the dead letter queue one (dead letter already had an entry; there is no retry entry and none was added — retry policy shipped earlier and adding it is outside this doc update). `docs/features/aggregates-and-events/flows.md`: the "no transaction and no outbox in the shipped code" note now describes what shipped (`IOutbox` appended inside the unit of work, `InMemoryOutbox` committing atomically with it, `OutboxRelay` publishing with `RetryPolicy` and the dead letter queue), keeping the accurate "no transaction in `save`" part. `docs/features/messaging/README.md`: the "Not built yet" bullet now lists only cross-process delivery and ordering guarantees, pointing at the shipped ADR-0016 pieces (`RetryPolicy`, dead letter queue, outbox/relay). `docs/features/messaging/flows.md` left unchanged: every statement there about the buses is still accurate (the buses themselves gained no retry, dead letter or outbox path).