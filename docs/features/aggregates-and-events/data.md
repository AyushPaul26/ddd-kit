---
title: Aggregates and events — data model
owner: Javier Plaza Sisqués
sources:
  - src/domain/entity/**
  - src/domain/aggregate-root/**
  - src/domain/events/**
  - src/infrastructure/repositories/in-memory-write-repository.ts
  - src/infrastructure/repositories/storage-key.ts
  - src/infrastructure/persistence/in-memory-event-store.ts
  - src/infrastructure/persistence/in-memory-snapshot-store.ts
  - src/infrastructure/persistence/event-sourced-repository.ts
verified: 6408c30
status: current
---

# Data model

The kit is a library with no database schema. These are the values it keeps in memory and hands to adapters.

```mermaid
classDiagram
    class Entity {
        id
    }
    class AggregateRoot {
        version
        events
    }
    class DomainEvent {
        eventId
        aggregateId
        aggregateVersion
    }
    class IStoredEvent {
        event
        position
    }
    class ISnapshot {
        stream
        version
        state
        takenAt
    }
    Entity <|-- AggregateRoot
    AggregateRoot <|-- EventSourcedAggregateRoot
    AggregateRoot --> DomainEvent : records
    IStoredEvent --> DomainEvent : wraps
    ISnapshot ..> EventSourcedAggregateRoot : restores
```

## Data dictionary

### Aggregate (`src/domain/aggregate-root/`)

| Field | Meaning | Valid values | Written by |
|---|---|---|---|
| `id` | Identity | A value object | Constructor |
| `version` | Concurrency token | Starts at 0 | Constructor. `apply`, `rehydrate` and `restoreVersion` on event-sourced aggregates. `InMemoryWriteRepository.save` raises the stored version, not the instance's, so reload before saving again |
| `events` (private) | Recorded, not yet handed over | | `record`. Emptied by `clearDomainEvents`, which the repositories call after a successful save. `clearDomainEvents(count)` removes only the oldest `count` |

### Event envelope (`src/domain/events/domain-event.ts`)

| Field | Meaning | Default in `generateEventMetadata` |
|---|---|---|
| `eventId` | Identifies the event | A new UUID v7 |
| `schemaVersion` | Version of the envelope schema | `DEFAULT_EVENT_SCHEMA_VERSION` (1) |
| `correlationId` | Groups the events of one business operation | A random UUID |
| `causationId` | Message that caused the event | `null` |
| `aggregateId`, `aggregateType` | Producer | Required from the caller |
| `aggregateVersion` | Aggregate version for this event | Required from the caller |
| `occurredAt` | When it happened | Required from the caller |

Each subclass declares `static readonly EVENT_NAME`, the stable name for serialization.
`InMemoryWriteRepository` overwrites `correlationId` and `causationId` while a message is being handled
([messaging](../messaging/README.md)). `EventSourcedRepository` does not.

In an event-sourced aggregate, the caller must give each new event `aggregateVersion = version + 1`. The kit
does not check it, and the event store takes a stream's version from its last event.

### Stored records

| Record | Fields | Notes |
|---|---|---|
| State-stored aggregate | `snapshot`, `version` | `snapshot` is whatever `toSnapshot` returns, kept as is. Each save stores `version + 1` |
| Stream | Events in append order | Stream version is the last event's `aggregateVersion`, or 0 |
| `IStoredEvent` | `event`, `position` | `position` is monotonic across streams, starting at 1 in `InMemoryEventStore` |
| `ISnapshot` | `stream`, `version`, `state`, `takenAt` | One per stream. `state` comes from the repository's `serialize`. Replay resumes at `version + 1` |

Keys come from `storageKey(id)` (`src/infrastructure/repositories/storage-key.ts`): the type and value of a
primitive, or the sorted entries of an object. `EventSourcedRepository` names streams and snapshots
`<aggregateType>:<storageKey(id)>`, for example `Order:string:0190a1b2-…`, so two aggregate types can share an id
and a store. Changing the `aggregateType` option leaves the stored streams behind.

## Retention

Nothing is pruned. `InMemoryWriteRepository.delete` removes one aggregate. The event store has no delete, and
all in-memory data is lost on restart.
