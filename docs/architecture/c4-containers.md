---
title: Layers (C4 level 2)
owner: Javier Plaza Sisqués
sources:
  - package.json
  - src/index.ts
  - src/*/index.ts
  - src/transport/mcp/index.ts
  - src/transport/graphql/index.ts
  - tests/architecture/**
verified: 6408c30
status: current
---

# Layers

The kit deploys nothing, so its "containers" are its subpath exports: five layers, plus two protocol subpaths that live inside `transport`. Each layer has its own entry point (`src/<layer>/index.ts`), compiled to `dist/<layer>/index.js` and `.d.ts` (`package.json:exports`). The package root re-exports `domain` only (`src/index.ts`).

```mermaid
flowchart TB
    subgraph kit["@jsisques/ddd-kit"]
        domain["<b>domain</b><br/>Entities, aggregates, value objects, events,<br/>criteria, repository ports"]
        application["<b>application</b><br/>Commands, queries, events, handlers and<br/>every application port, ApplicationException"]
        infrastructure["<b>infrastructure</b><br/>In-memory adapters, event-sourced repository,<br/>outbox relay, retry, circuit breaker, timeout"]
        transport["<b>transport</b><br/>Backend: Problem Details, validation,<br/>parseCriteria, auth ports, health, headers"]
        mcp["<b>mcp</b><br/>Tools that dispatch commands<br/>and queries"]
        graphql["<b>graphql</b><br/>Criteria and pagination inputs,<br/>error mapping"]
        presentation["<b>presentation</b><br/>Frontend: ProblemDetailsError,<br/>client headers, page view model, RequestState"]
    end
    application -->|"depends on"| domain
    infrastructure -->|"depends on"| application
    infrastructure -->|"depends on"| domain
    transport -->|"depends on"| application
    transport -->|"depends on"| domain
    presentation -->|"depends on"| application
    presentation -->|"depends on"| domain
    mcp -->|"uses the errors of"| transport
    graphql -->|"uses"| transport
    mcp -->|"depends on"| application
    graphql -->|"depends on"| domain
    sdk["@modelcontextprotocol/sdk<br/>(optional peer)"]
    gql["graphql<br/>(optional peer)"]
    mcp -->|"imports"| sdk
    graphql -->|"imports"| gql
```

## Dependency rule

| Layer | Import | May depend on |
|---|---|---|
| domain | `@jsisques/ddd-kit/domain` (also the package root) | nothing |
| application | `@jsisques/ddd-kit/application` | domain |
| infrastructure | `@jsisques/ddd-kit/infrastructure` | domain, application |
| presentation | `@jsisques/ddd-kit/presentation` | domain, application |
| transport | `@jsisques/ddd-kit/transport` | domain, application |

`tests/architecture/layers.spec.ts` treats the two protocol subpaths as part of the transport layer. Each has a stricter test of its own:

| Subpath | Import | May depend on | Enforced by |
|---|---|---|---|
| mcp | `@jsisques/ddd-kit/mcp` | domain, application, `src/transport/errors`, `@modelcontextprotocol/sdk` | `tests/architecture/mcp.spec.ts` |
| graphql | `@jsisques/ddd-kit/graphql` | domain, application, transport, `graphql` | `tests/architecture/graphql.spec.ts` |

No file outside those two folders may import them or their package, so an application that uses neither protocol does not need the peer dependency ([ADR-0021](../decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md)).

`tests/architecture/layers.spec.ts` enforces the layer rule: `ALLOWED` lists the permitted layers, and every relative import of a non-spec file (`tests/architecture/import-specifiers.ts` finds them with the TypeScript parser) under `src/<layer>/` must resolve to its own layer or an allowed one. The same test checks that each layer has an `index.ts` and a matching `./<layer>` entry in `package.json:exports`. Inbound adapters (presentation, transport) and outbound adapters (infrastructure) never import each other (comment in `layers.spec.ts`).

## What each layer holds

The entry points are the full list of exports. This table groups them by capability.

| Layer | Contents | Feature docs |
|---|---|---|
| domain | Entities and aggregates (state-stored and event-sourced), builders, domain events, value objects and their exceptions, criteria, repository, event store and snapshot ports (`src/domain/index.ts`) | [Aggregates and events](../features/aggregates-and-events/README.md), [Value objects](../features/value-objects/README.md), [Querying](../features/querying/README.md) |
| application | Commands, queries, integration events, their handler and bus ports, middleware and execution context, the messaging ports (serializer, publisher, consumer, outbox, inbox, dead letter queue), and the clock, unit of work, projection, cache, health, logger and metrics ports (`src/application/index.ts`) | [Messaging](../features/messaging/README.md), [Aggregates and events](../features/aggregates-and-events/README.md), [Resilience](../features/resilience/README.md), [Observability](../features/observability/README.md) |
| infrastructure | In-memory adapters of those ports, `EventSourcedRepository`, `OutboxRelay`, `RetryPolicy`, the circuit breaker, the timeout, the bus middlewares, `ConsoleLogger`, the clocks and `applyCriteria` (`src/infrastructure/index.ts`) | The same as application, plus [Querying](../features/querying/README.md) |
| transport | Problem Details, input validation, `parseCriteria`, the authenticator and authorizer ports, health responses, idempotent dispatch and the execution context from request headers (`src/transport/index.ts`) | [Errors](../features/errors/README.md), [Querying](../features/querying/README.md), [Messaging](../features/messaging/README.md), [Resilience](../features/resilience/README.md) |
| mcp | Tool registry, server bridge and tool error results (`src/transport/mcp/index.ts`) | [MCP](../features/mcp/README.md) |
| graphql | Criteria and pagination inputs, and the error mapping (`src/transport/graphql/index.ts`) | [GraphQL](../features/graphql/README.md) |
| presentation | Problem Details and GraphQL response errors, client headers, `criteriaToQueryString`, `toPageViewModel`, `RequestState` (`src/presentation/index.ts`) | [Errors](../features/errors/README.md), [Querying](../features/querying/README.md), [Messaging](../features/messaging/README.md), [Request state](../features/request-state/README.md) |

`infrastructure` needs a runtime with `node:async_hooks`: its entry point exports `AsyncLocalStorageExecutionContextStore` and `InMemoryUnitOfWork`, the only source files that import a Node built-in (`src/infrastructure/execution-context/async-local-storage-execution-context-store.ts`, `src/infrastructure/persistence/in-memory-unit-of-work.ts`).

The decisions behind the layers are [ADR-0001](../decisions/0001-release-0-2-0-builds-every-layer.md) and [ADR-0010](../decisions/0010-the-kit-defines-how-to-work.md).
