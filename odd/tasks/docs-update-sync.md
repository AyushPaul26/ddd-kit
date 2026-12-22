# Docs update sync (architecture-docs `update`)

Bring `docs/` in line with the code merged since each document's `verified` commit (oldest: `4794b3d`), per the architecture-docs skill `update` command.
Baseline: `main` at `6408c30`. Branch: `docs/update-sync`. Only `docs/`, the stale names in the root `README.md` and this file change; no source code.

## Specs

- S1 (user request, verbatim): "update" — resolved via the architecture-docs skill `update` command: "Find what changed... For each: re-read the changed code, update the document, set `verified` to the current commit and `status: current`. If a change contradicts an accepted ADR, do not edit the ADR: tell the user a new ADR is needed. New feature folders, endpoints, entities or env vars without docs: create or extend the matching document. Report what changed and what still needs a human."
- S2 (skill rule, verbatim): "Ground every statement. Name the file, symbol or command it comes from... Read the code before writing about it; never describe code you have not opened."
- S3 (skill rule, verbatim): "Never invent numbers or policy... If none says, write the question under **Open questions** in that document and leave the value as `TBD (owner: …)`."
- S4 (docs-check): after the update, `node <skill>/scripts/docs-check.mjs` reports nothing for any touched document; `verified: 6408c30` and `status: current` on each one.
- S5 (skill rules): one fact in one place, link instead of copying; Mermaid only with `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram` or `classDiagram`, under ~25 nodes, no emoji; mark deductions as `> Inferred: …`; never delete a human-written section that is still true.
- S6 (ownership of topics, so no fact is written twice): messaging owns integration events, serializer, publisher/consumer, retry policy, DLQ, outbox, inbox, idempotent dispatch, middleware, execution context and its headers, auth ports; aggregates-and-events owns event store, event-sourced repository, snapshots, unit of work, projections; resilience owns circuit breaker, timeout, cache, health; observability owns logger, metrics and their middlewares; querying owns criteria and pagination on every edge, GraphQL inputs included; errors owns every error mapping, GraphQL and MCP included; graphql and mcp own the subpath, its peer dependency and its entry points, and link to querying and errors.

## Tasks

- T1 (S1-S6) architecture: `docs/architecture/*`. Route: inline. Done.
- T2 (S1-S6) glossary: `docs/glossary.md`. Route: inline, after T3-T7, T11, T12. Done.
- T3 (S1-S6) aggregates-and-events: `docs/features/aggregates-and-events/*`. Route: gentle-ai-worker. Done.
- T4 (S1-S6) messaging: `docs/features/messaging/*`. Route: gentle-ai-worker. Done.
- T5 (S1-S6) querying and request-state: `docs/features/querying/*`, `docs/features/request-state/*`. Route: gentle-ai-worker. Done.
- T6 (S1-S6) value-objects: `docs/features/value-objects/*`. Route: gentle-ai-worker. Done.
- T7 (S1-S6) errors: `docs/features/errors/*`, `docs/operations/errors.md`. Route: gentle-ai-worker. Done.
- T8 (S1-S6) operations: `docs/operations/local-setup.md`, `docs/operations/release-and-publish.md`. Route: inline. Done.
- T9 dropped (L3): front matter on the ADRs.
- T10 (S4) close-out: `docs/README.md` index, docs-check over the whole tree, cross-document consistency. Route: inline. Done.
- T11 (S1-S6) new docs: `docs/features/resilience/*`, `docs/features/observability/*`. Route: gentle-ai-worker. Done.
- T12 (S1-S6) new docs: `docs/features/graphql/*`, `docs/features/mcp/*`. Route: gentle-ai-worker. Done.

## Log

- L1 (user, verbatim): "update" (architecture-docs skill, update command).
- L2 (evidence): docs-check found 20 stale documents and 22 front-matter findings at HEAD e70a124; no task was completed in that session.
- L3 (user, verbatim): "update", then "Continua". Resumed at HEAD 6408c30: 20 stale documents, 24 without front matter (23 ADRs and their index). T9 dropped: `update` does not ask for it, and `sources` on a frozen decision would report it stale on every code change. T11 and T12 added: no document covers resilience, observability, GraphQL or MCP.
- L4 (evidence): every task done. docs-check leaves only the 24 front-matter findings of `docs/decisions` (L3). `mermaid.parse` accepts all diagrams; it caught one broken since before this change (`messaging/flows.md`, a `;` in a message).
- L5 (evidence): behaviour reproduced against a build of 6408c30, not fixed here: `parseCriteria` ignores `maxPageSize` for an overflowing `pageSize`; `criteriaToQueryString` drops an empty `in`; `Timeout` leaves an unhandled rejection when the work throws synchronously; `ConsoleLogger` throws on BigInt and circular fields; `InMemoryEventStore` swaps the versions of `VersionConflictException`; `toProblemDetailsError` throws on a malformed pointer; `withClientHeaders` duplicates a lowercase `idempotency-key`; `InMemoryCache` keeps a `NaN` time to live forever; `JsonValueObject` keeps a reference to its input and counts inherited names as required keys; `rgb(999,0,0)` is accepted; wrong-case time zone aliases and `en-ZZ` are accepted.
