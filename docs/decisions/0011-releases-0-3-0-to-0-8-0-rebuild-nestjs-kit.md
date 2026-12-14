# ADR-0011: Releases 0.3.0 to 0.8.0 rebuild nestjs-kit in six steps

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| Release | Theme | What it ships | ADR |
|---------|-------|---------------|-----|
| `0.3.0` | Foundations | `Entity`, the event envelope, `Clock`, `IPersistenceMapper`, the value objects, bus middleware, the execution context | [ADR-0012](0012-entities-event-envelope-and-an-injected-clock.md), [ADR-0013](0013-the-kit-ports-the-value-objects-of-nestjs-kit.md), [ADR-0014](0014-buses-take-middleware-and-carry-an-execution-context.md), [ADR-0015](0015-persistence-unit-of-work-event-store-and-snapshots.md) |
| `0.4.0` | Persistence | Unit of work, event store, event-sourced aggregates and repository, snapshots | [ADR-0015](0015-persistence-unit-of-work-event-store-and-snapshots.md) |
| `0.5.0` | Reliable messaging | Integration events, serializer, broker ports, retry policy, dead letter, outbox and relay, inbox | [ADR-0016](0016-integration-events-travel-through-an-outbox-and-an-inbox.md) |
| `0.6.0` | Resilience and observability | Circuit breaker, timeout, cache, health indicators, logger and metrics | [ADR-0017](0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md), [ADR-0018](0018-observability-goes-through-logger-and-metrics-ports.md) |
| `0.7.0` | Processes | Projections; sagas once designed | [ADR-0019](0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md) |
| `0.8.0` | Edges | Auth ports, request headers, `Idempotency-Key`, health response, GraphQL, MCP, client helpers | [ADR-0020](0020-transport-and-presentation-edges.md), [ADR-0021](0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) |

## Context

[ADR-0010](0010-the-kit-defines-how-to-work.md) makes the kit a framework-free rebuild of `sisques-labs/nestjs-kit`. The owner reviewed the kit layer by layer against it and chose what each layer is missing (2026-12-14). The order follows dependencies: each release uses only what earlier ones shipped. The outbox needs the unit of work, projections need the global stream, and the edges expose what the inner layers already do.

## Consequences

- Each release is a minor version. On `0.x` a minor may break the API: `0.3.0` changes `DomainEvent` and `AggregateRoot`, and the `CHANGELOG` says so.
- Each piece is one issue and one pull request, as in `0.2.0`.
- Sagas are in scope but have no issue until their own decisions are taken.
