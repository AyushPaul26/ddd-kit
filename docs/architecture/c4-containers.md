---
title: Layers (C4 level 2)
owner: Javier Plaza Sisqués
sources:
  - package.json
  - src/index.ts
  - src/*/index.ts
  - tests/architecture/layers.spec.ts
verified: 4794b3d
status: current
---

# Layers

The kit deploys nothing, so its "containers" are its five subpath exports. Each is a layer with its own entry point (`src/<layer>/index.ts`), compiled to `dist/<layer>/index.js` and `.d.ts` (`package.json:exports`). The package root re-exports `domain` only (`src/index.ts`).

```mermaid
flowchart TB
    subgraph kit["@jsisques/ddd-kit"]
        domain["<b>domain</b><br/>Entities, aggregates, value objects, events,<br/>criteria, repository ports"]
        application["<b>application</b><br/>Commands, queries, handlers,<br/>bus, clock and unit-of-work ports, ApplicationException"]
        infrastructure["<b>infrastructure</b><br/>In-memory buses, repositories, clocks,<br/>persistence mapper, unit of work, applyCriteria"]
        transport["<b>transport</b><br/>Backend: Problem Details,<br/>validation, parseCriteria"]
        presentation["<b>presentation</b><br/>Frontend: ProblemDetailsError,<br/>page view model, RequestState"]
    end
    application -->|"depends on"| domain
    infrastructure -->|"depends on"| application
    infrastructure -->|"depends on"| domain
    transport -->|"depends on"| application
    transport -->|"depends on"| domain
    presentation -->|"depends on"| application
    presentation -->|"depends on"| domain
```

## Dependency rule

| Layer | Import | May depend on |
|---|---|---|
| domain | `@jsisques/ddd-kit/domain` (also the package root) | nothing |
| application | `@jsisques/ddd-kit/application` | domain |
| infrastructure | `@jsisques/ddd-kit/infrastructure` | domain, application |
| presentation | `@jsisques/ddd-kit/presentation` | domain, application |
| transport | `@jsisques/ddd-kit/transport` | domain, application |

`tests/architecture/layers.spec.ts` enforces it: `ALLOWED` lists the permitted layers, and every relative import (static, re-export, side-effect or dynamic) of a non-spec file under `src/<layer>/` must resolve to its own layer or an allowed one. The same test checks that each layer has an `index.ts` and a matching `./<layer>` entry in `package.json:exports`. Inbound adapters (presentation, transport) and outbound adapters (infrastructure) never import each other (comment in `layers.spec.ts`).

## What each layer holds

| Layer | Contents | Feature docs |
|---|---|---|
| domain | `Entity`, `AggregateRoot` (extends `Entity`), `Builder`, `DomainEvent` with its envelope, value objects (primitive, web and file) and their exceptions, `Criteria` and its parts, `PaginatedResult`, `FilterFieldRegistry`, `IReadRepository`, `IWriteRepository`, `VersionConflictException`, the `IEventStore`, `ISnapshotStore` and `ISnapshotPolicy` ports (`src/domain/index.ts`, `src/domain/events/`) | [Aggregates and events](../features/aggregates-and-events/README.md), [Value objects](../features/value-objects/README.md), [Querying](../features/querying/README.md) |
| application | `Command`, `Query`, handler and bus ports, the `IClock` and `IUnitOfWork` ports, `ApplicationException` (`src/application/index.ts`) | [Messaging](../features/messaging/README.md), [Errors](../features/errors/README.md) |
| infrastructure | `InMemoryCommandBus`, `InMemoryQueryBus`, `InMemoryEventBus`, bus exceptions, `SystemClock`, `FixedClock`, `IPersistenceMapper`, `InMemoryUnitOfWork`, `UnitOfWorkCommandBusMiddleware`, `UnitOfWorkNotActiveException`, `InMemoryEventStore`, `InMemorySnapshotStore`, `EveryNEventsSnapshotPolicy`, `applyCriteria`, `InMemoryWriteRepository`, `InMemoryReadRepository` (`src/infrastructure/index.ts`) | [Messaging](../features/messaging/README.md), [Querying](../features/querying/README.md), [Aggregates and events](../features/aggregates-and-events/README.md) |
| transport | `ErrorStatusRegistry`, `InvalidRequestException`, `UnauthenticatedException`, `toProblemDetails`, Standard Schema types, `validateInput`, `parseCriteria` (`src/transport/index.ts`) | [Errors](../features/errors/README.md), [Querying](../features/querying/README.md) |
| presentation | `toProblemDetailsError`, `criteriaToQueryString`, `toPageViewModel`, `RequestState` (`src/presentation/index.ts`) | [Errors](../features/errors/README.md), [Querying](../features/querying/README.md), [Request state](../features/request-state/README.md) |

The decisions behind the layers are [ADR-0001](../decisions/0001-release-0-2-0-builds-every-layer.md) and [ADR-0010](../decisions/0010-the-kit-defines-how-to-work.md).
