# ADR-0019: Projections rebuild from the global stream; sagas wait for their design

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Projections | An `IProjection` contract consumes events and updates a read model. Its checkpoint is a position of `readAll` ([ADR-0015](0015-persistence-unit-of-work-event-store-and-snapshots.md)); rebuilding means clearing the read model and reading from position 0 |
| Sagas | In scope: they coordinate aggregates or contexts by reacting to events and dispatching commands, with persisted state and compensations. Their contract is not designed yet |

## Context

The owner chose both (2026-12-14). A rebuildable projection needs a source that holds every event, so the owner added the global read to the event store. Sagas need decisions not taken yet: how their state is stored and correlated, timeouts, and how a compensation is declared.

## Consequences

- Only event-sourced aggregates feed a rebuildable projection; state-stored ones feed live projections.
- Sagas get their issue after a decision round of their own, still within `0.7.0`.
