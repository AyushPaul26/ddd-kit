---
title: Aggregates and events — components
owner: Javier Plaza Sisqués
sources:
  - src/domain/entity/**
  - src/domain/aggregate-root/**
  - src/domain/events/**
  - src/domain/builders/**
  - src/domain/repositories/**
  - src/infrastructure/repositories/**
  - src/infrastructure/persistence/**
  - src/application/persistence/**
  - src/application/events/**
  - src/application/clock/**
  - src/infrastructure/clock/**
  - src/infrastructure/buses/in-memory-event-bus.ts
verified: 4794b3d
status: current
---

# Aggregates and events

The building blocks an application uses to model stateful business concepts: an [entity](../../glossary.md)
base with identity, an [aggregate root](../../glossary.md) that extends it and records
[domain events](../../glossary.md), the event envelope every event carries, a
[builder](../../glossary.md) for constructing aggregates with required fields, the
[repository ports](../../glossary.md) that store aggregates and publish their events, the
[Clock](../../glossary.md) port that supplies event timestamps, the
[persistence mapper](../../glossary.md) contract that converts aggregates to and from the
stored model, the [unit of work](../../glossary.md) a command runs in and the [event store](../../glossary.md)
that persists event-sourced aggregates as streams of events.

Main use cases:

- Subclass `AggregateRoot` and call `record(event)` inside behaviour methods to emit events;
  each event class declares its stable name as `static readonly EVENT_NAME`.
- Persist an aggregate through `IWriteRepository.save`, which checks its `version` and publishes
  the recorded events after storing.
- Subclass `EventSourcedAggregateRoot` and call `apply(event)` to change the state and record the
  event together, or `rehydrate(events)` to rebuild the state and the version from a stored
  history without recording anything.
- Build an aggregate through `Builder.validate()` / `Builder.build()`, obtained from an
  `IBuilderFactory.create()`.
- Take event timestamps from an injected `IClock` (the domain never reads the system clock) and
  convert aggregates to the stored shape with an `IPersistenceMapper`.
- Persist event-sourced aggregates through `IEventStore.append(stream, events, expectedVersion)`
  (optimistic concurrency: a mismatch throws `VersionConflictException`), replay a stream with
  `read(stream, fromVersion)` to rehydrate, and feed projections with `readAll(fromPosition)`.
- Persist event-sourced aggregates through `EventSourcedRepository`, configured with an
  `ISnapshotStore` and an `ISnapshotPolicy` to load from the latest snapshot and replay only the
  events after it (ADR-0015).

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph domain["domain subpath (no dependencies)"]
        ENT["Entity\n(identity, equals by id)"]
        AR["AggregateRoot\n(event buffer, version)"]
        ESAR["EventSourcedAggregateRoot\n(apply, rehydrate)"]
        DE["DomainEvent\n(envelope, EVENT_NAME)"]
        GEM["generateEventMetadata"]
        BLD["Builder / IBuilderFactory"]
        WR["IWriteRepository (port)"]
        RR["IReadRepository (port)"]
        VCE["VersionConflictException"]
        ES["IEventStore (port)"]
        SNAP["ISnapshotStore / ISnapshotPolicy (ports)"]
    end
    subgraph application["application subpath"]
        EB["IEventBus (port)"]
        EH["IEventHandler (port)"]
        CLK["IClock (port)"]
        UOW["IUnitOfWork (port)"]
    end
    subgraph infrastructure["infrastructure subpath"]
        IMWR["InMemoryWriteRepository"]
        SK["storageKey"]
        IMEB["InMemoryEventBus"]
        IPM["IPersistenceMapper (contract)"]
        IMUOW["InMemoryUnitOfWork"]
        UOWMW["UnitOfWorkCommandBusMiddleware"]
        IMES["InMemoryEventStore"]
        IMS["InMemorySnapshotStore"]
        ENESP["EveryNEventsSnapshotPolicy"]
        SC["SystemClock"]
        FC["FixedClock"]
    end
    AR -->|"extends"| ENT
    ESAR -->|"extends"| AR
    AR -->|"record()"| DE
    DE --> GEM
    WR -.implemented by.-> IMWR
    IMWR -->|"version check fails"| VCE
    IMWR -->|"publish(peekDomainEvents())"| EB
    IMWR --> SK
    EB -.implemented by.-> IMEB
    IMEB -->|"handle(event)"| EH
    RR -.implemented by.-> IMRR["InMemoryReadRepository"]
    SC -.implements.-> CLK
    FC -.implements.-> CLK
    IMUOW -.implements.-> UOW
    UOWMW -->|"run(next)"| UOW
    IMES -.implements.-> ES
    IMES -->|"version mismatch"| VCE
    IMS -.implements.-> SNAP
    ENESP -.implements.-> SNAP
```

| Component | Responsibility | Code |
|---|---|---|
| `Entity<TId>` | Base for every entity: holds the id and null-safe `equals` (same class and equal id); two entities with the same id are the same entity whatever their other state. | `src/domain/entity/entity.ts` |
| `AggregateRoot<TId>` | Base for every aggregate; extends `Entity` (identity and equality come from it) and adds the optimistic-locking `version` (starts at 0) and the private event buffer with `record`, `peekDomainEvents`, `clearDomainEvents`. | `src/domain/aggregate-root/aggregate-root.ts` |
| `EventSourcedAggregateRoot<TId>` | Base for event-sourced aggregates: extends `AggregateRoot`; `apply(event)` changes the state (via the subclass `handleChange`) and records the event together, `rehydrate(events)` replays a stored history to rebuild the state and the version (the last event's `aggregateVersion`) without recording anything, and `restoreVersion(version)` restores the version from a snapshot. | `src/domain/aggregate-root/event-sourced-aggregate-root.ts` |
| `DomainEvent` | Base for every domain event: the envelope (`eventId`, `schemaVersion`, `correlationId`, `causationId`, `aggregateId`, `aggregateType`, `aggregateVersion`, `occurredAt`) plus the subclass payload. Each subclass declares its stable name as `static readonly EVENT_NAME`; serialization and routing use it, never the class name. Constructor is protected and requires the full metadata. | `src/domain/events/domain-event.ts` |
| `generateEventMetadata` | Builds a fresh envelope from a required `IEventMetadataInput`: the caller supplies `occurredAt` and the aggregate identity; `eventId` (UUID v7 via `generateUuidV7`) and `correlationId` are generated unless overridden. It never reads the clock. | `src/domain/events/domain-event.ts` |
| `IClock` | Application port that supplies the current time (`now(): Date`); domain code receives the present through it instead of reading the system clock. | `src/application/clock/clock.ts` |
| `SystemClock` / `FixedClock` | Clock adapters: `SystemClock` reads the system time (the one place in the kit meant to read the clock); `FixedClock` is frozen at one instant for tests and returns a fresh `Date` per call. | `src/infrastructure/clock/system-clock.ts`, `src/infrastructure/clock/fixed-clock.ts` |
| `IPersistenceMapper<TAggregate, TModel>` | Contract that converts an aggregate to and from the model persistence stores: `toPersistence` flattens the aggregate, `toDomain` reconstitutes it; the aggregate is never the stored model. | `src/infrastructure/persistence/persistence-mapper.ts` |
| `IUnitOfWork` | Port for the transaction a command runs in: `run(work)` commits the changes registered inside the work when it succeeds and discards them when it throws. | `src/application/persistence/unit-of-work.ts` |
| `InMemoryUnitOfWork` | In-memory unit of work for tests and prototypes: `registerChange` adds a change to the running work (a stack, so nested runs each get their own scope), commits run in registration order, a throwing work discards them; `UnitOfWorkNotActiveException` when registering outside a work. One process, nothing survives a restart. | `src/infrastructure/persistence/in-memory-unit-of-work.ts` |
| `UnitOfWorkCommandBusMiddleware` | `IBusMiddleware` that runs each command inside the unit of work (`handle` returns `unitOfWork.run(next)`): register it at the composition root with `bus.use(...)`. | `src/infrastructure/persistence/unit-of-work-middleware.ts` |
| `IEventStore` / `IStoredEvent` | Event store port: `append(stream, events, expectedVersion)` stores a batch only when the stream is at `expectedVersion` (0 for a never-written stream) and throws `VersionConflictException` otherwise; `read(stream, fromVersion)` returns the stream events with `aggregateVersion >= fromVersion`; `readAll(fromPosition)` returns every stored event with `position >= fromPosition` in one global order. `IStoredEvent` pairs each event with its monotonic position. | `src/domain/events/event-store.ts` |
| `InMemoryEventStore` | In-memory event store for tests and prototypes: per-stream append order, version check before storing anything, consecutive positions per appended event, one process, nothing survives a restart. | `src/infrastructure/persistence/in-memory-event-store.ts` |
| `ISnapshotStore` / `ISnapshot` | Snapshot store port: `load(stream)` returns the latest snapshot of the stream (or `null`), `save(snapshot)` replaces it; `ISnapshot` pairs the serialized `state` (opaque to the domain) with the `version` it represents and `takenAt`. Snapshots only skip replay: the event store stays the source of truth. | `src/domain/events/snapshot-store.ts` |
| `ISnapshotPolicy` / `EveryNEventsSnapshotPolicy` | Snapshot policy port: `shouldSnapshot(eventsSinceLastSnapshot)` decides when the repository takes a snapshot after a successful append; `EveryNEventsSnapshotPolicy(n)` takes one every `n` events (`n` an integer >= 1). | `src/domain/events/snapshot-policy.ts`, `src/infrastructure/persistence/every-n-events-snapshot-policy.ts` |
| `InMemorySnapshotStore` | In-memory snapshot store for tests and prototypes: one snapshot per stream (`save` replaces), one process, nothing survives a restart. | `src/infrastructure/persistence/in-memory-snapshot-store.ts` |
| `Builder<TProduct>` | Base for aggregate builders: `requiredFields()` + `validate()` (throws `FieldIsRequiredException`) + abstract `build()`. | `src/domain/builders/builder.ts` |
| `IBuilderFactory<TBuilder>` | Stateless factory injected into handlers; `create()` returns a fresh stateful builder per execution. | `src/domain/builders/builder-factory.ts` |
| `IWriteRepository` | Write port: `save`, `findById`, `delete`. | `src/domain/repositories/write.repository.ts` |
| `IReadRepository` | Read port, separate from the write port: `findById`, `findByCriteria`; returns read models, never aggregates. | `src/domain/repositories/read.repository.ts` |
| `VersionConflictException` | Code `VERSION_CONFLICT`; thrown when the aggregate's `version` is not the stored one. Carries `expectedVersion` and `actualVersion`. | `src/domain/repositories/version-conflict.exception.ts` |
| `InMemoryWriteRepository` | In-memory write adapter for tests and prototypes: optimistic locking by `version`, snapshot mapping, publishes events after storing. | `src/infrastructure/repositories/in-memory-write-repository.ts` |
| `storageKey` | Turns an id into a map key from its primitives, so equal value-object ids collide and `1` vs `'1'` do not. | `src/infrastructure/repositories/storage-key.ts` |
| `IEventBus` / `IEventHandler` | Application ports for delivering domain events. | `src/application/events/event-bus.ts`, `src/application/events/event-handler.ts` |
| `InMemoryEventBus` | Routes by exact event class, delivers in order to handlers in subscription order; the first handler that throws stops delivery and propagates. | `src/infrastructure/buses/in-memory-event-bus.ts` |

## Depends on / used by

- Uses: nothing outside the kit. `domain` depends on nothing; `infrastructure` depends on
  `domain` and `application` (see the layer table in the root `README.md`).
- Used by: application command handlers (which build and save aggregates), and the
  [value objects](../value-objects/README.md) that supply aggregate ids (`AggregateRoot<TId extends ValueObject>`).

> Inferred: `Builder`/`IBuilderFactory` have no code-level link to `AggregateRoot`; the kit
> expects applications to wire them (handler -> factory -> builder -> `save`) by convention.

## Planned vs shipped

Shipped (commit `4794b3d`): the components above, including every item of
[ADR-0012](../../decisions/0012-entities-event-envelope-and-an-injected-clock.md): the `Entity<TId>`
base that `AggregateRoot` extends (commit `28aeeee`), the complete envelope with `eventId`,
`aggregateId`, `aggregateType`, `aggregateVersion` and `EVENT_NAME`, and the `IClock` port with
`SystemClock`/`FixedClock` and the required `occurredAt` from the caller (commit `7d91a4e`).
`IPersistenceMapper` of [ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)
also ships (commit `8df920e`), and so does its unit of work: `IUnitOfWork`,
`InMemoryUnitOfWork` and `UnitOfWorkCommandBusMiddleware` (issue #25), its event-sourced
aggregate: `EventSourcedAggregateRoot` (issue #26), and its event store: `IEventStore`,
`IStoredEvent` and `InMemoryEventStore` (issue #27), its event-sourced repository:
`EventSourcedRepository` over `IEventStore` (issue #28), and its snapshots: `ISnapshotStore`,
`ISnapshotPolicy` and their in-memory implementations (issue #29).

Today `InMemoryWriteRepository` uses its own `toSnapshot`/`fromSnapshot` options, separate from
the event-sourced snapshots above.

## Findings

`docs/README.md` does not exist in git history (the `docs/` tree is untracked), so these compare
the root `README.md` with the code:

- The root `README.md` still says "`0.1.0` ships the `domain` layer; the other layers are on
  their way to `0.2.0`", but `src/` already contains `application`, `infrastructure`,
  `transport` and `presentation`, and `package.json` exports all five subpaths.
- Resolved since `3e4457b`: the root `README.md` event row now lists the complete envelope
  (`eventId`, aggregate id, type and version, `occurredAt` from the caller) and the `EVENT_NAME`
  convention, and its Application and Infrastructure tables list `IClock`, `SystemClock`,
  `FixedClock` and `IPersistenceMapper`.
- `IWriteRepository`'s doc comment ("only `save`, `findById` and `delete`") matches the root
  `README.md` repository row.

## Open questions

- Who clears the event buffer of an aggregate whose save succeeded but whose `publish` threw?
  The in-memory repository keeps the events and the stored state ([flows](flows.md)); the
  expected caller behaviour is not documented. `TBD (owner: Javier Plaza Sisqués)`
- Which layer is expected to own retry-after-conflict logic for handlers? `TBD (owner: Javier Plaza Sisqués)`

## See also

[Data model](data.md) · [Flows](flows.md) ·
[Value objects](../value-objects/README.md) ·
ADRs: [0004](../../decisions/0004-in-memory-repositories-and-criteria-evaluator.md),
[0010](../../decisions/0010-the-kit-defines-how-to-work.md),
[0012](../../decisions/0012-entities-event-envelope-and-an-injected-clock.md) (shipped),
[0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md),
[0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)
(`IPersistenceMapper`, the unit of work, `EventSourcedAggregateRoot`, the event store,
`EventSourcedRepository` and snapshots shipped)