# Kit definition, layer by layer

Objective: decide with the owner, layer by layer, what the kit is still missing to rebuild `sisques-labs/nestjs-kit` without NestJS, then record it as ADRs, `ROADMAP.md` and issues. Vision in ADR-0010 (PR #15, branch `docs/project-vision`). Runner: none (passive documentation; structural readback).

## Specs

- S1: "Tal y como está falta algo? Vayamos capa por capa"
- S2: "revisa tambien https://github.com/sisques-labs/nestjs-kit que es lo primero que desarollé y lo ue quiero rehacer en este repo pero bien definido y pensado para DDD agnostico al framework pero que tenga event sourcing outbox patter circuit breakers etc etc"
- S3: Each decision is recorded as the owner took it; names of new types are assumptions until written in an ADR.

## Tasks

| ID | S# | Scope | Route | Status |
|----|----|-------|-------|--------|
| T1 | S1, S2 | Domain decisions | inline | done (L3) |
| T2 | S1, S2 | Application decisions | inline | done (L4) |
| T3 | S1, S2 | Infrastructure decisions | inline | done (L5) |
| T4 | S1, S2 | Transport decisions | inline | done (L6) |
| T5 | S1, S2 | Presentation decisions | inline | done (L7) |
| T6 | S3 | ADRs 0011-0021, `ROADMAP.md`, README | inline | done (`e03ccf3`, `9f56d9f`) |
| T7 | S1 | Issues #16-#50, milestones 2-7, label `domain` | inline | done (L9) |

## Log

- L1 (2026-12-14, owner, verbatim): "Tal y como está falta algo? Vayamos capa por capa"
- L2: nestjs-kit inventory (explorer). It has a write-only KurrentDB event store, Kafka with Schema Registry, TypeORM and Mongo, winston, Prometheus, JWT and RBAC, GraphQL and MCP. It lacks an outbox, an inbox, a circuit breaker, retries, snapshots, sagas and projections. Flaws not to repeat: events lost on purpose when publishing fails, metrics that patch `bus.execute`, a hard dependency on `@nestjs/config`, the `ocurredAt` typo (checked in `src/shared/domain/events/base-event.interface.ts`). Its event metadata: eventId, eventType, aggregateRootId/Type, entityId/Type, occurredAt, schemaVersion, correlationId, causationId.
- L3 (2026-12-14, owner answers, domain):
  - `Entity<TId>` base; `AggregateRoot` extends it.
  - `DomainEvent` envelope adds `eventId`, `aggregateId`, `aggregateType`, `aggregateVersion` and a `static readonly EVENT_NAME`.
  - `occurredAt` becomes required, supplied through a `Clock` port from application; domain stops reading the clock.
  - Infrastructure boundary: ports + framework-free logic + in-memory implementation (event sourcing, outbox, circuit breaker...). Recorded in ADR-0010 (`a912481`).
  - Event-sourced aggregates rebuild themselves with `apply(event)` (`EventSourcedAggregateRoot`). The owner keeps the aggregate apart from the persistence model.
  - `IPersistenceMapper` contract (`toDomain`, `toPersistence`) for state-stored aggregates.
  - Value objects from nestjs-kit to port: email, url, slug, locale, timezone, ip, phone, phone-code; filename, mime-type; numeric-range, dimensions, length-unit, vector; color, hex, json. Not password.
- L4 (2026-12-14, owner answers, application):
  - Buses accept middleware through an `IBusMiddleware` port, `(message, next) => result`, on dispatch, ask and publish.
  - `IUnitOfWork.run(work)` port plus a command-bus middleware; the aggregate and its outbox entries are stored in one transaction.
  - `IntegrationEvent` (public, versioned contract) apart from `DomainEvent`, with a translator port; the outbox publishes integration events only.
  - Inbox / idempotency: an `IInbox` port remembering processed `eventId`s, plus an event-bus middleware that drops duplicates.
  - Sagas / process managers, with persisted state and compensations.
  - Projections: an `IProjection` contract with a checkpoint, so it can be rebuilt.
  - Execution context carrying correlationId, causationId, user and tenant from the incoming message to the outgoing events.
  - Observability: `ILogger` and `IMetrics` ports plus bus middlewares; the kit ships a console logger and in-memory metrics.
  - (from L3) `Clock` port.
- L5 (2026-12-14, owner answers, infrastructure):
  - Event store: `append(stream, events, expectedVersion)` throwing `VersionConflictException`, `read(stream, fromVersion)`, and global `readAll(fromPosition)` so projections rebuild from position 0. Generic `EventSourcedRepository`. Not chosen: snapshots, upcasters.
  - Outbox and messaging: `IOutbox` written inside the unit of work plus an `OutboxRelay` (at-least-once); `IMessagePublisher` / `IMessageConsumer` ports with in-memory implementations; `RetryPolicy` (exponential backoff, jitter, max attempts); `IDeadLetterQueue`; `IMessageSerializer` (JSON default) with an `EVENT_NAME` to class registry.
  - Resilience and more: circuit breaker (closed, open, half-open); timeout through `AbortSignal`; `ICache` with TTL and an in-memory implementation; `IHealthIndicator` with an aggregator. Not chosen: bulkhead, typed configuration.
- L6 (2026-12-14, owner answers, transport): execution context from headers (`x-correlation-id`, `traceparent`, echoed in the response); `Idempotency-Key` header wired to the inbox; health check response body (liveness, readiness); GraphQL (Criteria and pagination inputs, error mapping); MCP (tool registry dispatching commands and queries). GraphQL and MCP ship as subpaths `@jsisques/ddd-kit/graphql` and `/mcp` with optional peer dependencies. Not chosen: auth and permissions ports (user and tenant in the execution context are set by the application).
- L8 (2026-12-14, owner, verbatim): "Mete esto tambien - Auth: dejaste fuera los puertos de auth, así que el usuario y el tenant del contexto de ejecución los rellena cada aplicación. - Snapshots: también quedaron fuera, de modo que un stream largo se relee entero al cargar el agregado." Reverses L5 (snapshots) and L6 (auth): `ISnapshotStore` with a snapshot policy (for example every N events) enters infrastructure, and the `EventSourcedRepository` loads from the latest snapshot; `IAuthenticator` (token to principal) and `IAuthorizer` (permission per tenant) enter transport and fill the user and tenant of the execution context. The concrete JWT stays in the application.
- L9 (2026-12-14, owner, verbatim): "Si me encaja, escribe las adr y el roadmap y todas las issues si las tienes bien definidas y atómicas (si no no)" and "No le pongas el numero de version en el titulo, añade milestones (que sean coherentes no la version) y labels (no la version)". Releases 0.3.0 to 0.8.0 accepted. 35 issues created (#16-#50) with layer labels; milestones renamed by theme (Foundations, Persistence and event sourcing, Reliable messaging, Resilience and observability, Projections and sagas, Edges: auth, headers, GraphQL and MCP). Sagas got no issue: not well defined. PR #15 retitled.
- L7 (2026-12-14, owner answers, presentation): a client helper adding `x-correlation-id` and `Idempotency-Key` to requests; GraphQL response errors mapped to `ProblemDetailsError`.
