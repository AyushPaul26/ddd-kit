# ADR-0012: Entities, a full event envelope and an injected clock

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Entity | A base `Entity<TId>` holds the id and equality by id. `AggregateRoot` extends it and keeps the event buffer and the version |
| Event envelope | `DomainEvent` adds `eventId` (UUID v7), `aggregateId`, `aggregateType` and `aggregateVersion` to `schemaVersion`, `correlationId`, `causationId` and `occurredAt` |
| Event name | Each event class declares `static readonly EVENT_NAME`, as exceptions declare `CODE`. Serialization and routing use it, never the class name |
| Clock | `occurredAt` becomes required. A `Clock` port in `application` supplies it, with a system implementation and a fixed one for tests. `generateEventMetadata` stops calling `new Date()` |

## Context

`AggregateRoot` was the only base with identity, so an entity inside an aggregate had none. `DomainEvent` had no id, which made `causationId` ("id of the message that caused this event") impossible to fill from another event. Without a stable name, a minifier breaks any routing based on the class name. `src/domain/events/domain-event.ts` already marked `occurredAt` as a pending decision, because domain reading the clock makes tests depend on the time.

`sisques-labs/nestjs-kit` carried most of these fields, but spelled `ocurredAt` and never fixed it. The owner chose all of them (2026-12-14).

## Consequences

- Breaking change in `0.3.0`: every event subclass declares `EVENT_NAME` and receives the aggregate fields and `occurredAt`.
- The names `Entity`, `Clock`, `EVENT_NAME` and the field names are assumptions until their pull request.
