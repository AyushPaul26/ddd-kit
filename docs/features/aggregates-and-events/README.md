---
title: Aggregates and events — components
owner: Javier Plaza Sisqués
sources:
  - src/domain/entity/**
  - src/domain/aggregate-root/**
  - src/domain/events/**
  - src/domain/builders/**
  - src/domain/repositories/**
  - src/application/persistence/**
  - src/application/projections/**
  - src/application/clock/**
  - src/infrastructure/persistence/**
  - src/infrastructure/repositories/**
  - src/infrastructure/clock/**
verified: 6408c30
status: current
---

# Aggregates and events

The building blocks for stateful business concepts: [entities](../../glossary.md), aggregate roots and the
[domain events](../../glossary.md) they record, the repositories that store them, the unit of work a command
runs in, and event sourcing with an event store, snapshots and projections.

Main use cases:

- A state-stored aggregate extends `AggregateRoot`, records events in its behaviour methods and is saved
  through an `IWriteRepository`.
- An event-sourced aggregate extends `EventSourcedAggregateRoot` and is saved as a stream of events through
  `EventSourcedRepository`, optionally with snapshots.
- A projection builds a read model from the global stream of the event store, and can rebuild it.

## Components (C4 level 3)

### State-stored aggregates

```mermaid
flowchart TB
    app["Application code"]
    builder["Builder"]
    ar["AggregateRoot"]
    ent["Entity"]
    ev["DomainEvent"]
    repo["InMemoryWriteRepository"]
    bus["IEventBus"]
    clock["IClock"]
    uowmw["UnitOfWorkCommandBusMiddleware"]
    uow["IUnitOfWork"]

    app --> builder --> ar
    ar -->|extends| ent
    ar -->|records| ev
    app -->|now| clock
    app -->|save| repo
    repo -->|publish| bus
    uowmw -->|"run(next)"| uow
```

### Event-sourced aggregates and projections

```mermaid
flowchart TB
    es["EventSourcedAggregateRoot"]
    repo["EventSourcedRepository"]
    store["IEventStore"]
    snap["ISnapshotStore"]
    policy["ISnapshotPolicy"]
    app["Application code"]
    proj["IProjection"]

    repo -->|rehydrate| es
    repo -->|"append, read"| store
    repo -->|"load, save"| snap
    repo -->|shouldSnapshot| policy
    app -->|readAll| store
    app -->|"project, rebuild"| proj
```

| Component | Responsibility | Code |
|---|---|---|
| `Entity` | Identity and null-safe equality: same class and equal id | `src/domain/entity/entity.ts` |
| `AggregateRoot` | Adds `version`, the optimistic-locking token, and the buffer of recorded events | `src/domain/aggregate-root/aggregate-root.ts` |
| `EventSourcedAggregateRoot` | `apply` changes the state, records the event and advances the version. `rehydrate` replays a history without recording. Subclasses write `handleChange` | `src/domain/aggregate-root/event-sourced-aggregate-root.ts` |
| `DomainEvent`, `generateEventMetadata` | Event envelope and the factory that fills it. The caller passes the time | `src/domain/events/domain-event.ts` |
| `IClock`, `SystemClock`, `FixedClock` | Port for the current time, the system adapter and a frozen one for tests | `src/application/clock/clock.ts`, `src/infrastructure/clock/` |
| `Builder`, `IBuilderFactory` | Required-field validation before building. The factory gives a fresh builder per execution | `src/domain/builders/` |
| `IWriteRepository`, `IReadRepository` | Separate write and read ports. The read port returns read models, never aggregates | `src/domain/repositories/` |
| `VersionConflictException` | `VERSION_CONFLICT`: the version being written against is not the stored one | `src/domain/repositories/version-conflict.exception.ts` |
| `InMemoryWriteRepository` | State-stored adapter: version check, store, then publish the events | `src/infrastructure/repositories/in-memory-write-repository.ts` |
| `InMemoryReadRepository` | Views filled with `put` and `remove`. Search is described in [querying](../querying/README.md) | `src/infrastructure/repositories/in-memory-read-repository.ts` |
| `storageKey` | Map key built from the id's primitives. Stream names put the aggregate type before it | `src/infrastructure/repositories/storage-key.ts` |
| `IPersistenceMapper` | Contract between an aggregate and its stored model. No implementation ships | `src/infrastructure/persistence/persistence-mapper.ts` |
| `IUnitOfWork`, `InMemoryUnitOfWork` | Runs a work and commits its registered changes only if it succeeds | `src/application/persistence/unit-of-work.ts`, `src/infrastructure/persistence/in-memory-unit-of-work.ts` |
| `UnitOfWorkCommandBusMiddleware` | Runs each command inside the unit of work | `src/infrastructure/persistence/unit-of-work-middleware.ts` |
| `UnitOfWorkNotActiveException` | `UNIT_OF_WORK_NOT_ACTIVE`: a change registered outside `run` | `src/infrastructure/persistence/unit-of-work-not-active.exception.ts` |
| `IEventStore`, `InMemoryEventStore` | Streams of events with a version check, plus one global order | `src/domain/events/event-store.ts`, `src/infrastructure/persistence/in-memory-event-store.ts` |
| `EventSourcedRepository` | Write repository over the event store. It does not publish on the event bus, and `delete` throws | `src/infrastructure/persistence/event-sourced-repository.ts` |
| `ISnapshotStore`, `InMemorySnapshotStore` | Latest snapshot of each stream. The event store stays the source of truth | `src/domain/events/snapshot-store.ts`, `src/infrastructure/persistence/in-memory-snapshot-store.ts` |
| `ISnapshotPolicy`, `EveryNEventsSnapshotPolicy` | Decides when to snapshot | `src/domain/events/snapshot-policy.ts`, `src/infrastructure/persistence/every-n-events-snapshot-policy.ts` |
| `IProjection` | Contract with `checkpoint`, `project` and `rebuild`. No implementation and no runner ship | `src/application/projections/projection.ts` |

The in-memory adapters run in one process and lose everything on restart.

## What the unit of work covers

Only changes passed to `InMemoryUnitOfWork.registerChange` are held back, and the one kit adapter that does so
is `InMemoryOutbox` ([messaging](../messaging/README.md)). `InMemoryWriteRepository` and `InMemoryEventStore`
store immediately, so a command that throws after saving leaves the aggregate stored.

Each `run` of `InMemoryUnitOfWork` owns its scope, carried with `AsyncLocalStorage`, so runs that overlap in time
never see each other's changes. A nested `run` joins the outer one: its changes commit or are discarded with it,
and if only the nested one throws, only its changes are discarded. Await it: a nested `run` that ends with changes
after the outer one has settled rejects with `UnitOfWorkNotActiveException`.

Registered changes may be synchronous or asynchronous and commit in registration order.
The outer run waits for asynchronous changes. A throwing or rejecting change rejects that run and
prevents later changes from running; already committed changes are not rolled back.

## Depends on / used by

- Uses: [value objects](../value-objects/README.md) for ids, and the event bus and execution context of
  [messaging](../messaging/README.md). `domain` depends on no other layer.
- Used by: application command handlers, and the outbox, which registers with the unit of work.

> Inferred: nothing in the code links `Builder` to `AggregateRoot`. Applications wire them by convention.

## Planned vs shipped

[ADR-0012](../../decisions/0012-entities-event-envelope-and-an-injected-clock.md) and
[ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) ship, with the limits
described above. From [ADR-0019](../../decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md),
the projection contract ships and sagas do not.

## Findings

- `readAll` includes the position it is given. `IProjection` documents resuming with
  `readAll(projection.checkpoint)`, which delivers the last consumed event again. Read from `checkpoint + 1`
  until this is fixed (`src/application/projections/projection.ts`).
- `InMemoryEventStore.append` passes the versions to `VersionConflictException` in the opposite order from
  `InMemoryWriteRepository`, so its `expectedVersion`, `actualVersion` and message are swapped
  (`src/infrastructure/persistence/in-memory-event-store.ts`).

## Open questions

- Who clears the event buffer of an aggregate whose save succeeded but whose `publish` threw?
  `TBD (owner: Javier Plaza Sisqués)`
- Which layer owns retry after a version conflict? `TBD (owner: Javier Plaza Sisqués)`
- `IProjection` is synchronous. How should a read model over a database implement it?
  `TBD (owner: Javier Plaza Sisqués)`

## See also

[Data model](data.md) · [Flows](flows.md) · [Glossary](../../glossary.md) ·
[Value objects](../value-objects/README.md) · [Messaging](../messaging/README.md) · ADRs:
[0004](../../decisions/0004-in-memory-repositories-and-criteria-evaluator.md),
[0012](../../decisions/0012-entities-event-envelope-and-an-injected-clock.md),
[0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md),
[0019](../../decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md)
