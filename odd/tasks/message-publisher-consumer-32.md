# Feature: Message publisher and consumer ports (issue #32)

Piece 3 of the *Reliable messaging* milestone (ADR-0016). Ports `IMessagePublisher` and
`IMessageConsumer` in the application layer, in-memory adapters in infrastructure, and a
failing handler error that always reaches the caller. Depends on #31 (already shipped:
`IMessageSerializer`, `EventNameRegistry`, `IntegrationEvent`).

## Specs

- S1: "IMessagePublisher and IMessageConsumer ports." (issue #32, What)
- S2: "In-memory implementations." (issue #32, What)
- S3: "A failing handler is never swallowed: the error reaches the caller." (issue #32, What)

## Design (pinned in Log L2, follows ADR-0002 and the event-bus precedent)

- Ports live in `src/application/messages/`: `message-publisher.ts` (`IMessagePublisher`)
  and `message-consumer.ts` (`IMessageConsumer`), kebab-case files, rich JSDoc, no `I`-prefix waiver needed (both start with `I` as interfaces).
- `IMessagePublisher.publish(event: IntegrationEvent): Promise<void>`.
- `IMessageConsumer` exposes handler registration keyed by event name and a delivery
  method that invokes the matching handler; delivery returns `Promise<void>` and the
  handler's error propagates (rejects with the original error object), mirroring
  `InMemoryEventBus` "stops at the first handler that throws".
- Handler type: `(event: IntegrationEvent) => void | Promise<void>`, exported.
- Adapters in `src/infrastructure/` following the buses precedent (`InMemory*` naming);
  `InMemoryMessagePublisher` records published events so tests (and later #35 relay) can
  observe them; `InMemoryMessageConsumer` stores handlers per event name.
- Retry, dead letter, outbox relay, inbox: NOT in this issue (#33-#36).

## Tasks

- T1 (S1): Ports `IMessagePublisher`, `IMessageConsumer` + handler type in
  `src/application/messages/`; type-level spec colocated with existing
  `src/application/messages.spec.ts` pattern. Route: worker. Commit: d081eb3.
- T2 (S2, S3): `InMemoryMessagePublisher` and `InMemoryMessageConsumer` adapters in
  `src/infrastructure/` with colocated specs; error-propagation test asserts
  `rejects.toBe(failure)` and that stored data is unaffected on failure. Route: worker. Commit: d081eb3.
- T3 (S1-S3): Barrel exports (`src/application/index.ts`, `src/infrastructure/index.ts`),
  docs touch if `docs/features/messaging/README.md` enumerates messaging ports, and
  `pnpm check` green. Route: worker. Commit: d081eb3.

## Log

- L1 (user): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/32" — issue #32 body: ports `IMessagePublisher`/`IMessageConsumer`, in-memory implementations, a failing handler is never swallowed; piece 3 of Reliable messaging (ADR-0016); depends on #31 (closed).
- L2 (orchestrator decision): method signatures are not fixed in ADR-0016; pinned per Design section above using ADR-0002 method-name conventions (`publish`; handlers `handle`-style callbacks) and the event-bus error-propagation precedent (`in-memory-buses.spec.ts`).