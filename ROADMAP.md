# Roadmap

What the kit builds next, in order. The decisions behind each step are in its [ADRs](docs/decisions/README.md).

When a release is planned, add it here with its ADRs and issues. When it is published to npm, remove it from here.

## Release 0.2.0: every layer

Decided by [ADR-0001](docs/decisions/0001-release-0-2-0-builds-every-layer.md). Built in this order, because each layer may depend only on the ones before it:

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | `application`: command, query and event bus ports, handler contracts, `ApplicationException` | [ADR-0002](docs/decisions/0002-buses-are-application-ports-with-in-memory-adapters.md), [ADR-0003](docs/decisions/0003-handlers-fail-with-typed-exceptions.md) |[#4](https://github.com/JSisques/ddd-kit/issues/4) |
| 2 | `infrastructure`: in-memory buses | [ADR-0002](docs/decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) |[#5](https://github.com/JSisques/ddd-kit/issues/5) |
| 3 | `infrastructure`: in-memory `Criteria` evaluator and in-memory repositories | [ADR-0004](docs/decisions/0004-in-memory-repositories-and-criteria-evaluator.md) |[#6](https://github.com/JSisques/ddd-kit/issues/6) |
| 4 | `transport`: Problem Details errors and the status registry | [ADR-0005](docs/decisions/0005-errors-are-rfc-9457-problem-details.md), [ADR-0006](docs/decisions/0006-http-status-comes-from-a-per-context-registry.md) |[#7](https://github.com/JSisques/ddd-kit/issues/7) |
| 5 | `transport`: input validation through Standard Schema | [ADR-0007](docs/decisions/0007-input-is-validated-through-standard-schema.md) |[#8](https://github.com/JSisques/ddd-kit/issues/8) |
| 6 | `transport` and `presentation`: `Criteria` in the query string | [ADR-0008](docs/decisions/0008-criteria-in-the-query-string-uses-brackets.md) |[#9](https://github.com/JSisques/ddd-kit/issues/9) |
| 7 | `presentation`: Problem Details client, pagination view model, request state | [ADR-0009](docs/decisions/0009-presentation-ships-errors-pagination-and-request-state.md) |[#10](https://github.com/JSisques/ddd-kit/issues/10) |

## Next: rebuilding nestjs-kit

Decided by [ADR-0011](docs/decisions/0011-releases-0-3-0-to-0-8-0-rebuild-nestjs-kit.md). Each milestone uses only what earlier ones shipped. The version that ships each milestone is decided when it is released.

### [Foundations](https://github.com/JSisques/ddd-kit/milestone/2)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | `Entity`, extended by `AggregateRoot` | [ADR-0012](docs/decisions/0012-entities-event-envelope-and-an-injected-clock.md) | [#16](https://github.com/JSisques/ddd-kit/issues/16) |
| 2 | Full event envelope, `EVENT_NAME` and the `Clock` port | [ADR-0012](docs/decisions/0012-entities-event-envelope-and-an-injected-clock.md) | [#17](https://github.com/JSisques/ddd-kit/issues/17) |
| 3 | `IPersistenceMapper` | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#18](https://github.com/JSisques/ddd-kit/issues/18) |
| 4 | Value objects from nestjs-kit: web, files, numbers and measures, format | [ADR-0013](docs/decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md) | [#19](https://github.com/JSisques/ddd-kit/issues/19), [#20](https://github.com/JSisques/ddd-kit/issues/20), [#21](https://github.com/JSisques/ddd-kit/issues/21), [#22](https://github.com/JSisques/ddd-kit/issues/22) |
| 5 | Bus middleware | [ADR-0014](docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) | [#23](https://github.com/JSisques/ddd-kit/issues/23) |
| 6 | Execution context | [ADR-0014](docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) | [#24](https://github.com/JSisques/ddd-kit/issues/24) |

### [Persistence and event sourcing](https://github.com/JSisques/ddd-kit/milestone/3)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | Unit of work and its command-bus middleware | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#25](https://github.com/JSisques/ddd-kit/issues/25) |
| 2 | `EventSourcedAggregateRoot` | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#26](https://github.com/JSisques/ddd-kit/issues/26) |
| 3 | Event store: `append`, `read`, `readAll` | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#27](https://github.com/JSisques/ddd-kit/issues/27) |
| 4 | `EventSourcedRepository` | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#28](https://github.com/JSisques/ddd-kit/issues/28) |
| 5 | Snapshots | [ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md) | [#29](https://github.com/JSisques/ddd-kit/issues/29) |

### [Reliable messaging](https://github.com/JSisques/ddd-kit/milestone/4)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | `IntegrationEvent` and the translator | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#30](https://github.com/JSisques/ddd-kit/issues/30) |
| 2 | Serializer and event name registry | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#31](https://github.com/JSisques/ddd-kit/issues/31) |
| 3 | Publisher and consumer ports | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#32](https://github.com/JSisques/ddd-kit/issues/32) |
| 4 | Retry policy | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#33](https://github.com/JSisques/ddd-kit/issues/33) |
| 5 | Dead letter queue | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#34](https://github.com/JSisques/ddd-kit/issues/34) |
| 6 | Outbox and relay | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#35](https://github.com/JSisques/ddd-kit/issues/35) |
| 7 | Inbox | [ADR-0016](docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) | [#36](https://github.com/JSisques/ddd-kit/issues/36) |

### [Resilience and observability](https://github.com/JSisques/ddd-kit/milestone/5)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | Circuit breaker | [ADR-0017](docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md) | [#37](https://github.com/JSisques/ddd-kit/issues/37) |
| 2 | Timeout | [ADR-0017](docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md) | [#38](https://github.com/JSisques/ddd-kit/issues/38) |
| 3 | Cache | [ADR-0017](docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md) | [#39](https://github.com/JSisques/ddd-kit/issues/39) |
| 4 | Health indicators | [ADR-0017](docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md) | [#40](https://github.com/JSisques/ddd-kit/issues/40) |
| 5 | Logger and metrics | [ADR-0018](docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md) | [#41](https://github.com/JSisques/ddd-kit/issues/41) |

### [Projections and sagas](https://github.com/JSisques/ddd-kit/milestone/6)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | Projections | [ADR-0019](docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md) | [#42](https://github.com/JSisques/ddd-kit/issues/42) |
| 2 | Sagas | [ADR-0019](docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md) | None yet: needs its own decisions |

### [Edges: auth, headers, GraphQL and MCP](https://github.com/JSisques/ddd-kit/milestone/7)

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | Authenticator and authorizer ports | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#43](https://github.com/JSisques/ddd-kit/issues/43) |
| 2 | Execution context from headers | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#44](https://github.com/JSisques/ddd-kit/issues/44) |
| 3 | `Idempotency-Key` | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#45](https://github.com/JSisques/ddd-kit/issues/45) |
| 4 | Liveness and readiness responses | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#46](https://github.com/JSisques/ddd-kit/issues/46) |
| 5 | GraphQL subpath | [ADR-0021](docs/decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) | [#47](https://github.com/JSisques/ddd-kit/issues/47) |
| 6 | MCP subpath | [ADR-0021](docs/decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) | [#48](https://github.com/JSisques/ddd-kit/issues/48) |
| 7 | Client correlation and idempotency headers | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#49](https://github.com/JSisques/ddd-kit/issues/49) |
| 8 | GraphQL errors to `ProblemDetailsError` | [ADR-0020](docs/decisions/0020-transport-and-presentation-edges.md) | [#50](https://github.com/JSisques/ddd-kit/issues/50) |

## Later

Ideas left for after these milestones, none of them decided:

| Idea | Why it waits |
|------|--------------|
| A scaffolding CLI, as a `bin` of this package | Its templates need their own decisions ([ADR-0010](docs/decisions/0010-the-kit-defines-how-to-work.md)) |
| A base presenter | One layer too many for small applications ([ADR-0009](docs/decisions/0009-presentation-ships-errors-pagination-and-request-state.md)) |
