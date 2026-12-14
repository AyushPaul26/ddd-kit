# ADR-0002: Command, query and event buses are application ports with in-memory adapters

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Contracts | `application` defines the ports `ICommandBus`, `IQueryBus` and `IEventBus`, and the handler contracts for commands, queries and domain events |
| Implementations | `infrastructure` ships one in-memory implementation of each bus, with no framework |
| Commands and queries | One handler per command or query type |
| Domain events | Any number of handlers per event type |
| Method names | `ICommandBus.dispatch`, `IQueryBus.ask`, `IEventBus.publish`; handlers expose `execute` (commands and queries) or `handle` (events) |
| Result types | A command or query declares what its handler returns as a type argument (`Command<TResult>`, `Query<TResult>`), so the bus returns that type |

## Context

Without a bus, every application wires its own dispatching, and each one does it differently. A concrete bus inside `application` would mix the mechanism with the contract and break the ports-and-adapters split that the layers follow.

As ports, the buses let an application keep the in-memory ones or plug in its own, for example NestJS CQRS or a message broker, without touching its handlers.

## Consequences

- Handlers depend only on `application`, never on a bus implementation.
- The in-memory buses run in one process. Delivery across processes, retries and ordering guarantees belong to the adapters an application writes.
- The write repository publishes the events an aggregate records. After it stores the aggregate, it hands `peekDomainEvents()` to `IEventBus` and then calls `clearDomainEvents()`, as `AggregateRoot` already documents. Settled in [#4](https://github.com/JSisques/ddd-kit/issues/4) (2026-12-14). An outbox, left for later, would store the events in the same transaction instead of publishing them in the same call.
