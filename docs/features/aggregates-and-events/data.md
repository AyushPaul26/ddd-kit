---
title: Aggregates and events — data model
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
  - src/application/clock/**
verified: 4794b3d
status: current
---

# Data model

This is a library, not a service: there is no database schema. The "data model" is the type model
of the entity base, the aggregate, its event envelope, its builder, the repository and
persistence-mapper ports, plus the snapshot the in-memory write repository stores internally.

```mermaid
classDiagram
    class Entity~TId~ {
        <<abstract>>
        +TId id
        +equals(other) boolean
    }
    class AggregateRoot~TId~ {
        +number version
        -DomainEvent[] events
        #record(event) void
        +peekDomainEvents() readonly DomainEvent[]
        +clearDomainEvents() void
    }
    class DomainEvent {
        +string eventId
        +number schemaVersion
        +string correlationId
        +string|null causationId
        +string aggregateId
        +string aggregateType
        +number aggregateVersion
        +Date occurredAt
    }
    class IEventMetadata {
        <<interface>>
        +string eventId
        +number schemaVersion
        +string correlationId
        +string|null causationId
        +string aggregateId
        +string aggregateType
        +number aggregateVersion
        +Date occurredAt
    }
    class IEventMetadataInput {
        <<interface>>
        +Date occurredAt
        +string aggregateId
        +string aggregateType
        +number aggregateVersion
        +string eventId?
        +number schemaVersion?
        +string correlationId?
        +string|null causationId?
    }
    class IPersistenceMapper~TAggregate,TModel~ {
        <<interface>>
        +toDomain(model) TAggregate
        +toPersistence(aggregate) TModel
    }
    class Builder~TProduct~ {
        <<abstract>>
        #requiredFields() Record
        +validate() void
        +build() TProduct
    }
    class IBuilderFactory~TBuilder~ {
        <<interface>>
        +create() TBuilder
    }
    class IWriteRepository~TId,TAggregate~ {
        <<interface>>
        +save(aggregate) Promise~void~
        +findById(id) Promise~TAggregate|null~
        +delete(id) Promise~void~
    }
    class IInMemoryWriteRepositoryOptions {
        <<interface>>
        +IEventBus eventBus
        +toSnapshot(aggregate) TSnapshot
        +fromSnapshot(snapshot, version) TAggregate
    }
    Entity <|-- AggregateRoot : extends
    AggregateRoot --> DomainEvent : records
    DomainEvent ..> IEventMetadata : implements
    IEventMetadataInput ..> IEventMetadata : feeds generateEventMetadata
    IBuilderFactory --> Builder : creates
    IWriteRepository ..> AggregateRoot : saves
    IInMemoryWriteRepositoryOptions ..> IWriteRepository : configures
    IPersistenceMapper ..> AggregateRoot : maps to and from
```

The `EVENT_NAME` convention is not a field: each `DomainEvent` subclass declares
`static readonly EVENT_NAME` (SCREAMING_SNAKE_CASE, like the exception `CODE`) and serialization
and routing use it, never the class name (`src/domain/events/domain-event.ts` doc comment).

## Data dictionary

### Entity (`src/domain/entity/entity.ts`)

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `id` | `TId extends ValueObject` | Entity identity; `equals` compares by class + equal id and is null-safe. | Any value object | Constructor |

### AggregateRoot (`src/domain/aggregate-root/aggregate-root.ts`)

`AggregateRoot<TId>` extends `Entity<TId>`: `id` and `equals` come from the base; the aggregate
adds `version` and the event buffer.

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `id` (from `Entity`) | `TId extends ValueObject` | Aggregate identity; equality is by class + equal id (`equals`). | Any value object | Constructor; reconstituted by the repository via `fromSnapshot` |
| `version` | `number` | Optimistic-locking concurrency token. A new aggregate starts at 0; a reconstituted one receives the stored version. | >= 0 | Constructor; the write repository increments it on each successful save |
| `events` (private) | `DomainEvent[]` | Event buffer. `peekDomainEvents` returns a copy without draining; only `clearDomainEvents` empties it. | — | `record()` inside behaviour methods; cleared by the repository after publishing |

The aggregate exposes no persistence state (`isNew`, `markPersisted`, etc.); see
`src/domain/aggregate-root/aggregate-root.spec.ts`.

### DomainEvent envelope (`src/domain/events/domain-event.ts`)

`generateEventMetadata(input: IEventMetadataInput)` builds the envelope: the caller supplies
`occurredAt` and the aggregate identity (required); `eventId` and `correlationId` are generated
unless the input overrides them; `schemaVersion` defaults to `DEFAULT_EVENT_SCHEMA_VERSION` and
`causationId` to `null`.

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `eventId` | `string` | UUID v7 that identifies this event. | UUID v7 (via `generateUuidV7`) | `generateEventMetadata`; overridable |
| `schemaVersion` | `number` | Envelope schema version. `DEFAULT_EVENT_SCHEMA_VERSION = 1`. | `1` by default | `generateEventMetadata`; overridable |
| `correlationId` | `string` | Groups every event produced by one business operation. | UUID (via `crypto.randomUUID`) | `generateEventMetadata`; overridable to propagate |
| `causationId` | `string \| null` | Id of the message that caused this event, or `null` when it has no cause. | — | `generateEventMetadata`; overridable |
| `aggregateId` | `string` | Id of the aggregate that produced this event. | — | Caller, via `IEventMetadataInput` |
| `aggregateType` | `string` | Name of the aggregate class that produced this event. | — | Caller, via `IEventMetadataInput` |
| `aggregateVersion` | `number` | Version of the aggregate when the event was produced. | — | Caller, via `IEventMetadataInput` |
| `occurredAt` | `Date` | When the event happened; required, and the domain never reads the clock. | — | Caller, via `IEventMetadataInput` (an `IClock` in the application layer: `src/application/clock/clock.ts`) |

### Builder (`src/domain/builders/builder.ts`, `builder-factory.ts`)

The base class carries no fields of its own: subclasses expose `requiredFields()` (a
`Record<string, unknown>` whose `null`/`undefined` entries make `validate()` throw
`FieldIsRequiredException`) and implement `build()`.

### In-memory stored record (`src/infrastructure/repositories/in-memory-write-repository.ts`)

| Field | Type | Meaning | Written by |
|---|---|---|---|
| `snapshot` | `TSnapshot` | Whatever `toSnapshot(aggregate)` returns; stored as is, so `toSnapshot` must return a new value. | `save` |
| `version` | `number` | Stored version: `storedVersion + 1` on each successful save; `0` is treated as "never stored" (`stored.get(key)?.version ?? 0`). | `save` |

The map key comes from `storageKey(id)` (`src/infrastructure/repositories/storage-key.ts`):
value-object ids are keyed by their sorted primitives, primitives by `typeof:value`.

### Persistence mapper (`src/infrastructure/persistence/persistence-mapper.ts`)

`IPersistenceMapper<TAggregate, TModel>` declares `toDomain(model: TModel): TAggregate` and
`toPersistence(aggregate: TAggregate): TModel`. It ships as a contract only; no implementation
exists in the kit. The aggregate is never the stored model: `toPersistence` flattens the
aggregate into the stored shape and `toDomain` reconstitutes it
([ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)). The
spec round-trips a sample aggregate through a plain model preserving `id`, `name` and `version`
(`src/infrastructure/persistence/persistence-mapper.spec.ts`).

### Unit of work (`src/application/persistence/unit-of-work.ts`, `src/infrastructure/persistence/in-memory-unit-of-work.ts`)

`IUnitOfWork.run<T>(work: () => T | Promise<T>): Promise<T>` is the transaction a command runs in
([ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)); only
`run` is on the port, and the real "aggregate and its outbox entries in one transaction" adapter
ships with the event store (0.4.0).

`InMemoryUnitOfWork` (infrastructure) implements it for tests and prototypes: one process,
nothing survives a restart.

| Member | Type | Meaning | Written by |
|---|---|---|---|
| `run(work)` | `(work) => Promise<T>` | Opens a transaction scope (a stack, so nested runs each get their own scope), awaits `work`, then runs the changes registered in that scope in registration order. When `work` throws, the scope's changes are discarded (no commit runs) and the error is rethrown unchanged. A commit that itself throws propagates after the changes already committed in that scope; the remaining changes of the scope do not run. | Composition root, or `UnitOfWorkCommandBusMiddleware` around each command |
| `registerChange(commit)` | `(commit: () => void) => void` | Adds a change to the transaction the current `run` is executing. Throws `UnitOfWorkNotActiveException` outside any running work: a silent no-op would hide a wiring bug. | Command handlers inside `run` |

`UnitOfWorkCommandBusMiddleware` (infrastructure) is the `IBusMiddleware` that runs each command
inside the unit of work: `handle(message, next)` returns `unitOfWork.run(next)`, so the handler
runs inside the transaction and any change it registered commits or is discarded with the command.
The buses are untouched (ADR-0014) and the middleware never calls `next` twice.

### Event store (`src/domain/events/event-store.ts`, `src/infrastructure/persistence/in-memory-event-store.ts`)

`IEventStore` is the storage of event-sourced aggregates as streams of `DomainEvent`
([ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):

| Member | Meaning |
|---|---|
| `append(stream, events, expectedVersion)` | Stores the batch only when the stream is at `expectedVersion` (0 for a never-written stream; the stored version is the last event's `aggregateVersion`). On a mismatch it throws `VersionConflictException` and stores nothing. |
| `read(stream, fromVersion)` | The stream events with `aggregateVersion >= fromVersion`, in stream order (`0` returns the whole stream); an unknown stream is empty. |
| `readAll(fromPosition)` | Every stored event with `position >= fromPosition`, in one global order: by position, the append order the store assigned across streams. Feeds the projections of [ADR-0019](../../decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md). |

`IStoredEvent` pairs each stored `DomainEvent` with its `position`: a monotonic number the store
assigns to each appended event (consecutive within one append batch). `InMemoryEventStore`
(infrastructure) implements the port for tests and prototypes: one process, nothing survives a
restart.

### Snapshots (`src/domain/events/snapshot-store.ts`, `src/infrastructure/persistence/in-memory-snapshot-store.ts`)

`ISnapshotStore` keeps the latest snapshot of each event-sourced stream
([ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):

| Member | Meaning |
|---|---|
| `load(stream)` | The latest snapshot of the stream, or `null` when it has none. |
| `save(snapshot)` | Stores the snapshot, replacing the previous one of the stream. |

`ISnapshot` pairs the serialized `state` (opaque to the domain: the repository's snapshot
options own how it is serialized and restored) with the `version` it represents and `takenAt`;
replay resumes at `version + 1` because `read` is inclusive. `ISnapshotPolicy.shouldSnapshot(eventsSinceLastSnapshot)`
decides when the repository takes one after a successful append;
`EveryNEventsSnapshotPolicy(n)` takes it every `n` events. `InMemorySnapshotStore` (infrastructure)
implements the port for tests and prototypes: one process, nothing survives a restart.

## Retention

`InMemoryWriteRepository`, `InMemoryEventStore` and `InMemorySnapshotStore` keep everything in one
process and lose it on restart (`delete` removes one id). No other retention rule exists in the kit.

## Open questions

- None for this document.