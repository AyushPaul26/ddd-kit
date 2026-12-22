# ADR-0015: Persistence goes through a unit of work, a mapper, an event store and snapshots

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Persistence mapper | An `IPersistenceMapper<TAggregate, TModel>` contract with `toDomain(model)` and `toPersistence(aggregate)`. The aggregate is never the stored model |
| Unit of work | An `IUnitOfWork.run(work)` port and a command-bus middleware that wraps each command in it. The aggregate and its outbox entries are stored in one transaction |
| Event-sourced aggregate | `EventSourcedAggregateRoot` extends `AggregateRoot`: `apply(event)` changes the state and records the event, and rehydration replays the history to rebuild the state and the version |
| Event store | `append(stream, events, expectedVersion)` throws `VersionConflictException` on a mismatch; `read(stream, fromVersion)`; `readAll(fromPosition)` reads every stream in one global order |
| Event-sourced repository | A generic `EventSourcedRepository` reads the stream, rehydrates and appends the new events |
| Snapshots | An `ISnapshotStore` port and a snapshot policy (for example every N events). The repository loads from the latest snapshot and replays only the events after it |
| Not chosen | Upcasters for old `schemaVersion` events |

Each port ships with an in-memory implementation.

## Context

The owner keeps the aggregate apart from what the database stores (2026-12-14): a state-stored aggregate goes through a mapper, and an event-sourced one stores only events. How an aggregate changes on each event is a business rule, so `apply` lives in the domain. `sisques-labs/nestjs-kit` only appended to KurrentDB and swallowed failures: no read side, no snapshots.

## Consequences

- An aggregate chooses its model: state-stored with `AggregateRoot` and a mapper, or event-sourced with `EventSourcedAggregateRoot`.
- `readAll` feeds the projections of [ADR-0019](0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md).
- Every method of `IEventStore` and `ISnapshotStore` returns a `Promise`, so applications can back them with a real database, and the repository awaits them (decided in issue [#168](https://github.com/JSisques/ddd-kit/issues/168)).
- `EventSourcedRepository` requires an `aggregateType` and puts it in the stream name, so two types that share an id and a store have separate streams and snapshots (decided in issue [#171](https://github.com/JSisques/ddd-kit/issues/171)).
- The mapper ships in `0.3.0`; the rest ships in `0.4.0`.
- Each `InMemoryUnitOfWork.run` owns its scope, carried with `AsyncLocalStorage`. A nested run joins the outer one: nothing commits until the outer run succeeds, and a nested run that throws discards only its own changes (decided in issue #167).
