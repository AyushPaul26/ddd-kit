# Carry an execution context through the buses (issue #24)

Piece 9 of the *Foundations* milestone (ADR-0014): messages handled by the buses travel with an execution context (`correlationId`, `causationId`, the user and the tenant); events recorded while handling take its `correlationId` and use the handled message's id as `causationId`; the mechanism is portable outside Node.
Branch: `feat/carry-execution-context-24`. Route: T1–T5 one delegated writer (dependent chain, background); T6 parent inline (exports, docs, suite, commit).

## Specs

S1 (issue JSisques/ddd-kit#24, verbatim):

> - The context of the message being handled carries `correlationId`, `causationId`, the user and the tenant.

S2 (issue #24, verbatim):

> - Events recorded while handling a message take its `correlationId` and use its id as `causationId`.

S3 (issue #24, verbatim):

> - The way the context travels works outside Node.

S4 (ADR-0014 `docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md`, verbatim):

> The context of the message being handled carries `correlationId`, `causationId`, the user and the tenant. Events recorded while handling it take those values, without passing them by hand.

> How the context travels (an `AsyncLocalStorage`-like port or an explicit argument) is decided in its pull request; the kit must still run outside Node.

S5 (user decisions via question UI, verbatim option labels): "Puerto de store ambiental (recomendado)" — the bus establishes the context around handler execution; events and middleware read it through `currentHandledMessage()` / `currentExecutionContext()` without passing it by hand; portable default store plus an `AsyncLocalStorage` adapter for Node. "Argumento opcional (recomendado)" — `dispatch(command, context?)` / `ask(query, context?)`; when omitted, the bus derives the context (correlationId continuity; causationId = id of the message being handled); the envelopes only gain an `id`.

## Design (decided in this document, per S5)

- `IExecutionContext` (application, `src/application/execution-context/execution-context.ts`): `{ correlationId: string; causationId: string | null; userId: string | null; tenantId: string | null }`. User and tenant are nullable ids until the ADR-0020 auth ports exist (milestone 7, issue #43); the ADR allows "or from the application".
- `IHandledMessage` (application): `{ context: IExecutionContext; messageId: string | null }` — what travels while a message is handled; `messageId` is null when the context does not travel with a bus dispatch.
- `IExecutionContextStore` port (application, `execution-context-store.ts`): `run<T>(message: IHandledMessage, fn: () => T | Promise<T>): T | Promise<T>` and `current(): IHandledMessage | undefined`. Accessors: `configureExecutionContextStore(store)`, `runWithMessage(message, fn)`, `currentHandledMessage()`, `currentExecutionContext()`.
- Default store: keeps the runs in progress in start order and reports the latest one's message; each run removes its own entry when it settles (any order), so it is nesting-safe and nothing stays current once every run has settled; documented limitation: while runs overlap outside Node, a run can read the message of one that started after it, so configure the ALS store in Node. (Was: save previous / restore in `finally`, replaced after native review L9.)
- Infrastructure: `AsyncLocalStorageExecutionContextStore` (`src/infrastructure/execution-context/`, `node:async_hooks`) — isolates concurrent runs; a composition root enables it with one line. The port and the default store keep the kit running outside Node (S3): no Node API in application or domain.
- `Command` and `Query` bases gain `readonly id: string`, initialized with the domain `generateUuidV7()` (application may import domain).
- `ICommandBus.dispatch(command, context?)` and `IQueryBus.ask(query, context?)` — additive optional parameter on the ports and the in-memory implementations. Effective context: explicit context used as given; otherwise derived from `currentHandledMessage()` (same `correlationId` and user/tenant; `causationId` = current `messageId`); otherwise fresh (`correlationId` = fresh uuid v7, remaining fields null).
- Buses wrap handler execution with `store.run({ context: effective, messageId: command.id }, invoke)`; middleware is untouched (ADR-0014 preserved) and can read the ambient message.
- `InMemoryWriteRepository.save` stamps the recorded events before publishing when a handled message is ambient: `correlationId` ← context's, `causationId` ← handled message id (S2). The ambient context wins over envelope defaults; a contained readonly-cast helper does the stamping (documented). Outside handling, events keep the `generateEventMetadata` defaults (fresh correlationId, `causationId: null`).
- The event bus is unchanged; subscribers run inside the dispatch's ambient context because `save` publishes within `store.run`.

## Tasks

- T1 (S1, S3, S5): application execution-context module — `IExecutionContext`, `IHandledMessage`, `IExecutionContextStore`, accessors, default slot store + colocated spec — route: writer (background), done, RED→GREEN 8/8, commit: 011a96c.
- T2 (S1, S3, S5): infrastructure `AsyncLocalStorageExecutionContextStore` + spec proving concurrent-run isolation — route: writer (background), done, RED→GREEN 4/4, commit: 011a96c.
- T3 (S2, S5): `id` (uuid v7) on `Command`/`Query` + `src/application/messages.spec.ts` updates (`Object.keys` includes `id`, ids unique) — route: writer, done, RED→GREEN 7/7, commit: 011a96c.
- T4 (S1, S2, S5): bus integration — optional context parameter on `ICommandBus.dispatch` / `IQueryBus.ask` (ports + in-memory impls), derive/nest rules, handler and middleware visibility; extend `src/infrastructure/buses/in-memory-buses.spec.ts` — route: writer, done, RED→GREEN 37/37 (file; +10 tests), commit: 011a96c.
- T5 (S2): `InMemoryWriteRepository.save` stamps recorded events from the ambient handled message + spec (stamped inside a dispatch: correlationId + causationId = command id; untouched outside handling) — route: writer, done, RED→GREEN 15/15 (file; +2 tests), commit: 011a96c.
- T6 (S1–S5): flat re-exports (`src/application/index.ts`, `src/infrastructure/index.ts`), docs (ADR-0014 mechanism note, glossary rows, messaging feature doc, root README), `pnpm check` green, work-unit commit — route: parent inline, done, commit: 011a96c (code) + this commit (docs).

## Log

L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/24"

L2 (user decisions via question UI): propagation → "Puerto de store ambiental (recomendado)"; context entry → "Argumento opcional (recomendado)".

L3 (evidence): baseline `pnpm vitest run` green on main `be48ac7`: 53 files / 576 tests. Depends-on issues #17 and #23 CLOSED. Issue #24 labels: infrastructure, application.

L4 (slice boundary): commit 011a96c holds 858 authored changed lines (implementation + 26 new tests + this document), past the ~400-line guideline; kept as one commit following the repo's one-commit-per-piece convention (#22 held 856 lines the same way). Delivery shape (PR) is the user's call.

L5 (verification): `pnpm check` green after T6 — typecheck OK, eslint OK (--max-warnings=0), vitest 55 files / 602 tests (576 baseline + 26 new, all baseline tests still pass), build OK. Writer TDD evidence: RED per task (module-not-found, Object.keys ['name'] vs ['id','name'], 10 bus tests, repository stamp mismatch) then GREEN; two spec-only typing slips fixed by the writer (no source impact).

L9 (native review, owner asked "Si, haz la revision"): lineage review-7371f97990ab8d5d (base be48ac7, committed-only, lenses resilience/readability/reliability, 3 reviewer runs + 1 refuter, about $0.59) returned correction_required on two CRITICAL deterministic introduced findings, R3/R4-slot-store-stale-leak: the default store restored `previous` on settle, so overlapping runs finishing in start order left a finished message current forever (later saves stamped with it, later dispatches derived from it, crossing users and tenants). Non-blocking: R2-001 (spec title wording), R3-missing-concurrency-coverage, R3-stamp-overrides-null-cause. Owner chose "Sí: fix del store + test de regresión". RED: new overlap test failed and the leak also poisoned the next test (2 failed / 7 passed); fix: list of active runs, each removes its own entry on settle; GREEN 9/9.

L10 (owner: "Arreegla los no bloqueantes, uno por cada commit y haz review y crea la pr"): 4ebbfe9 test title (R2-001); 42c29b6 overlapping bus dispatches end to end through the ALS store (R3-missing-concurrency-coverage); aefe155 stamp keeps causationId when messageId is null, RED then GREEN (R3-stamp-overrides-null-cause); pnpm check 605/605. The first fix commit was made before pnpm check exposed two spec typecheck errors and was amended. Note: the owner asked to "crear la pr"; PR #61 already exists for this branch, so this is read as pushing these commits to it. RDD assess on 5a893dd..HEAD: medium, reviewDue false (under_budget, 98 lines); owner asked for the review anyway.

L6 (docs): ADR-0014 gained a "Mechanism (decided in issue #24)" section; glossary gained Middleware, Execution context, Correlation ID and Causation ID rows and the Bus row lost its stale "planned" note; messaging feature doc documents the execution context (components, section, shipped/planned split) with `verified: 011a96c`; root README Application and Infrastructure tables list the new exports.