---
title: Aggregates and events — flows
owner: Javier Plaza Sisqués
sources:
  - src/domain/entity/**
  - src/domain/aggregate-root/**
  - src/domain/events/**
  - src/domain/repositories/**
  - src/infrastructure/repositories/**
  - src/application/clock/**
  - src/infrastructure/buses/in-memory-event-bus.ts
verified: 4794b3d
status: current
---

# Flows

All flows describe the shipped code. Ground rules read from the source:

- `InMemoryWriteRepository.save` accepts an aggregate only when its `version` equals the stored
  one (`0` for an id never stored) and stores it at `storedVersion + 1`
  (`src/infrastructure/repositories/in-memory-write-repository.ts`).
- After storing, it publishes `aggregate.peekDomainEvents()` on the `IEventBus` and then calls
  `aggregate.clearDomainEvents()`.
- `InMemoryEventBus.publish` delivers events in order, each to its handlers in subscription order,
  one at a time; the first handler that throws stops the delivery and its error propagates
  (`src/infrastructure/buses/in-memory-event-bus.ts`).
- Events carry their `occurredAt` from the caller: application code takes the time from an
  injected `IClock` (`src/application/clock/clock.ts`) and passes it to `generateEventMetadata`
  (`src/domain/events/domain-event.ts`); the domain never reads the clock.

## Save an aggregate: record -> version check -> publish

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant C as IClock
    participant A as AggregateRoot
    participant R as InMemoryWriteRepository
    participant B as IEventBus
    participant Hn as IEventHandler

    H->>C: now()
    C-->>H: occurredAt
    H->>A: behaviour method (builds event via generateEventMetadata)
    A->>A: record(event) -> event buffer
    H->>R: save(aggregate)
    R->>R: key = storageKey(id)
    R->>R: storedVersion = stored.version ?? 0
    alt aggregate.version !== storedVersion
        R-->>H: throws VersionConflictException (see below)
    else version matches
        R->>R: stored.set(key, { toSnapshot(aggregate), storedVersion + 1 })
        R->>B: publish(aggregate.peekDomainEvents())
        loop each event, each subscribed handler in order
            B->>Hn: handle(event)
        end
        B-->>R: resolved
        R->>A: clearDomainEvents()
        R-->>H: resolved
    end
```

Grounded in `InMemoryWriteRepository.save`
(`src/infrastructure/repositories/in-memory-write-repository.ts`) and
`src/infrastructure/repositories/in-memory-repositories.spec.ts` ("publishes the recorded events
after storing, then clears them"). The event-construction steps are grounded in
`generateEventMetadata(input: IEventMetadataInput)` (`src/domain/events/domain-event.ts`),
which requires `occurredAt` from the caller, and in the root `README.md` example that builds the
metadata from `clock.now()`.

Note the order: the aggregate is **stored first**, events published second. `save` still has no
transaction of its own, but the outbox planned by
[ADR-0015](../../decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) and
[ADR-0016](../../decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) now
ships: integration events are appended inside a unit of work through the `IOutbox` port
(`src/application/messages/outbox.ts`), and `InMemoryOutbox` registers each append with
`InMemoryUnitOfWork.registerChange`
(`src/infrastructure/messaging/in-memory-outbox.ts`), so an entry commits atomically with the work
and is discarded when the work throws. The `OutboxRelay`
(`src/infrastructure/messaging/outbox-relay.ts`) then publishes the pending entries under a
`RetryPolicy`, marking each sent or ending it in the dead letter queue — delivery at least once.

## Conflict path: stale version

Two callers load the same aggregate at version `n`; the first saves (stored becomes `n + 1`); the
second saves its stale copy.

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as InMemoryWriteRepository
    participant B as IEventBus

    H->>R: save(stale copy, version n)
    R->>R: storedVersion = n + 1
    R-->>H: throws VersionConflictException(key, n+1, n)
    Note over R: nothing stored, nothing published
    Note over H: aggregate keeps its recorded events
```

`VersionConflictException` (`src/domain/repositories/version-conflict.exception.ts`) carries
code `VERSION_CONFLICT`, `expectedVersion` (the stored one) and `actualVersion` (the aggregate's).
Its doc comment states the caller's contract: "reload and retry, or give up". The spec
("rejects a save from a stale copy") confirms that on conflict nothing is published
(`published` stays at the first save's events) and the stale aggregate keeps its buffer.

The same check rejects a new aggregate (version 0) whose id is already stored, and an aggregate
carrying a version that was never stored
(`src/infrastructure/repositories/in-memory-repositories.spec.ts`).

## Partial failure: the event bus throws

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as InMemoryWriteRepository
    participant B as IEventBus
    participant Hn as IEventHandler

    H->>R: save(aggregate, version n)
    R->>R: stored at version n + 1
    R->>B: publish(peekDomainEvents())
    B->>Hn: handle(event)
    Hn-->>B: throws
    B-->>R: rejects (error propagates)
    Note over R: clearDomainEvents() NOT called
    R-->>H: error
    Note over H: aggregate stays stored AND keeps its events
```

The class doc comment states this explicitly: "If the bus throws, the aggregate stays stored and
keeps its events." A retry of `save` with the same in-memory instance would now fail the version
check (stored is `n + 1`, aggregate is `n`), so the documented recovery is reload-and-retry; what
happens to the already-stored state in that case is not specified in code.
`TBD (owner: Javier Plaza Sisqués)` — see Open questions in [README](README.md).

## Read an aggregate

```mermaid
sequenceDiagram
    autonumber
    participant H as Application code
    participant R as InMemoryWriteRepository

    H->>R: findById(id)
    R->>R: stored = map.get(storageKey(id))
    alt found
        R-->>H: fromSnapshot(snapshot, version) — a new instance
    else unknown id
        R-->>H: null
    end
```

`findById` returns a new instance each time, so changes are not saved without `save()`
(`src/infrastructure/repositories/in-memory-repositories.spec.ts`).

## Retries, timeouts, idempotency

None exist in the shipped code: `save` and `publish` are single attempts, and
`InMemoryEventBus` has no retry. Resilience (retries, circuit breaker) is planned by
[ADR-0017](../../decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md).