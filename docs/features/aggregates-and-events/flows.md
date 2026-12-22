---
title: Aggregates and events — flows
owner: Javier Plaza Sisqués
sources:
  - src/domain/aggregate-root/**
  - src/domain/events/**
  - src/domain/repositories/**
  - src/application/persistence/**
  - src/application/projections/**
  - src/infrastructure/persistence/**
  - src/infrastructure/repositories/in-memory-write-repository.ts
verified: 6408c30
status: current
---

# Flows

## Save a state-stored aggregate

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as InMemoryWriteRepository
    participant B as IEventBus

    H->>R: save(aggregate)
    alt aggregate.version differs from the stored version (0 if never stored)
        R-->>H: VersionConflictException, nothing stored or published
    else versions match
        R->>R: store toSnapshot(aggregate) at version + 1
        R->>B: publish(peekDomainEvents())
        alt a handler throws
            B-->>R: rejects
            R-->>H: error, aggregate stays stored and keeps its events
        else all handlers succeed
            B-->>R: resolved
            R->>R: aggregate.clearDomainEvents()
            R-->>H: resolved
        end
    end
```

On a conflict the caller reloads and retries, or gives up. After a failed publish, saving the same instance
again conflicts, because the stored version has moved. `findById` builds a new instance with `fromSnapshot`,
or returns `null`. `save` makes one attempt. Retries are in [resilience](../resilience/README.md), and reliable
delivery through the outbox is in [messaging](../messaging/README.md).

## Load an event-sourced aggregate

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as EventSourcedRepository
    participant S as ISnapshotStore
    participant E as IEventStore
    participant A as EventSourcedAggregateRoot

    H->>R: findById(id)
    R->>S: load(stream), only when snapshots are configured
    alt snapshot found
        R->>A: create, restore(state), restoreVersion
        R->>E: read(stream, version + 1)
        R->>A: rehydrate(later events)
        R-->>H: aggregate
    else no snapshot
        R->>E: read(stream, 0)
        alt no events
            R-->>H: null
        else events
            R->>A: create, rehydrate(events)
            R-->>H: aggregate
        end
    end
```

Errors from `load`, `restore` or `read` reach the caller.

## Save an event-sourced aggregate

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as EventSourcedRepository
    participant E as IEventStore
    participant S as ISnapshotStore

    H->>R: save(aggregate)
    R->>E: append(stream, events, version - events.length)
    alt append rejects, for example with VersionConflictException
        E-->>H: same error, events stay on the aggregate
    else appended
        R->>R: aggregate.clearDomainEvents(events.length)
        opt snapshots configured and the policy says so
            R->>S: save(snapshot)
        end
        R-->>H: resolved
    end
```

The expected version is right only if every recorded event went through `apply`. The snapshot step runs after
the events are stored, so its errors never fail the save. They go to `onSnapshotError` when configured, and a
failure of that hook is swallowed too. The policy receives `version` minus the last snapshot's version.

The repository awaits both stores. An event recorded on the aggregate while `append` is pending stays in the
buffer for the next save, and no snapshot is taken until the buffer is empty.

## Run a command in a unit of work

```mermaid
sequenceDiagram
    autonumber
    participant B as Command bus
    participant M as UnitOfWorkCommandBusMiddleware
    participant U as InMemoryUnitOfWork
    participant H as Command handler

    B->>M: handle(command, next)
    M->>U: run(next)
    U->>H: execute
    H->>U: registerChange(commit), through an adapter
    alt handler throws
        U-->>B: same error, registered changes discarded
    else handler succeeds
        U->>U: run commits in registration order
        U-->>B: result
    end
```

A commit that throws stops the remaining ones and does not undo the earlier ones. See
[what the unit of work covers](README.md).

## Consume and rebuild a projection

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant E as IEventStore
    participant P as IProjection

    opt rebuild
        H->>P: rebuild()
        P->>P: clear read model, checkpoint = 0
    end
    H->>E: readAll(checkpoint + 1)
    E-->>H: stored events in global order
    H->>P: project(events)
    P->>P: update read model, move checkpoint
```

The application drives this loop. `rebuild` only clears and resets. It reads nothing by itself. Only
event-sourced aggregates are in the global stream, so only they can feed a rebuild. The `+ 1` differs from the
doc comment of `IProjection`, see [Findings](README.md).
