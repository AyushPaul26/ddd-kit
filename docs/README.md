# @jsisques/ddd-kit — documentation

`@jsisques/ddd-kit` is a TypeScript library of framework-free DDD building blocks, one subpath per layer. It defines the contracts and conventions of each layer and ships in-memory adapters for tests and prototypes; real adapters belong to each application ([ADR-0010](decisions/0010-the-kit-defines-how-to-work.md)).

The code is organized by layer. The feature docs below group it by capability, so one feature can span several layers (querying runs from `domain` to `presentation`).

## Start here

- [Run it locally](operations/local-setup.md): Node, pnpm and `pnpm check`
- [Glossary](glossary.md): the terms every other document uses
- [System context](architecture/c4-context.md) → [Layers](architecture/c4-containers.md): who uses the kit and how its five layers and two protocol subpaths depend on each other

## Features

| Feature | What it does |
|---|---|
| [aggregates-and-events](features/aggregates-and-events/README.md) | Entities, aggregates (state-stored and event-sourced), domain events, repositories, the unit of work, the event store, snapshots and projections |
| [value-objects](features/value-objects/README.md) | `ValueObject`, its primitive, web and file, number and measure, and format subclasses, with their exceptions |
| [messaging](features/messaging/README.md) | Commands, queries and events with their buses, the execution context, integration events with the outbox and inbox, and the auth, header and idempotency pieces at the edges |
| [querying](features/querying/README.md) | `Criteria`, `applyCriteria`, the query-string and GraphQL inputs and the page view model |
| [errors](features/errors/README.md) | Typed exceptions, their mapping to Problem Details, GraphQL and MCP, and how the client reads them |
| [request-state](features/request-state/README.md) | `RequestState`, the four states of a request in a UI |
| [resilience](features/resilience/README.md) | The circuit breaker, the timeout, the cache and the health checks |
| [observability](features/observability/README.md) | The logger and metrics ports and the bus middleware that feeds them |
| [graphql](features/graphql/README.md) | The `@jsisques/ddd-kit/graphql` subpath and its optional peer dependency |
| [mcp](features/mcp/README.md) | The `@jsisques/ddd-kit/mcp` subpath: tools that dispatch commands and queries |

## Decisions

The ADRs live in [decisions/](decisions/README.md), which lists every one with its status. Start with [ADR-0010](decisions/0010-the-kit-defines-how-to-work.md) (what the kit is) and [ADR-0011](decisions/0011-releases-0-3-0-to-0-8-0-rebuild-nestjs-kit.md) (what comes next, see also the [roadmap](../ROADMAP.md)).

## Operations

- [Error catalog](operations/errors.md): every exception code, its layer and its HTTP status
- [Release and publish](operations/release-and-publish.md): release-please, GitHub releases and npm trusted publishing

Not written because a library has nothing to put in them: deployment, NFRs, config, runbooks, security and generated API contracts.

## Keeping this current

Every document lists the code it describes (`sources`) and the commit it was last checked at (`verified`). Run `/skill:architecture-docs check` to see what changed since, and `/skill:architecture-docs update` to bring it up to date.
