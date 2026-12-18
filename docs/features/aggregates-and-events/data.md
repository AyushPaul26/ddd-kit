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

## Retention

`InMemoryWriteRepository` keeps everything in one process and loses it on restart
(`delete` removes one id). No other retention rule exists in the kit.

## Open questions

- None for this document.