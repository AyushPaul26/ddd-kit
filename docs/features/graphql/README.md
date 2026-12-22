---
title: GraphQL — overview
owner: Javier Plaza Sisqués
sources:
  - src/transport/graphql/**
  - package.json
  - tests/architecture/graphql.spec.ts
  - tests/contracts/graphql-error.spec.ts
verified: 6408c30
status: current
---

# GraphQL

`@jsisques/ddd-kit/graphql` holds the server-side helpers an application calls from its GraphQL layer. It
ships no schema, resolvers or server.

Main use cases:

- A resolver turns its filter, sort and pagination arguments into a `Criteria` (see [querying](../querying/README.md)).
- The application turns anything thrown into a `GraphQLError` (see [errors](../errors/README.md) for the mapping rules).

## Entry point and peer dependency

The subpath resolves to `dist/transport/graphql/index.js` (`package.json` `exports`). Neither the root nor
`@jsisques/ddd-kit/transport` re-exports it.

`graphql` is an optional peer dependency, `^16.9.0 || ^17.0.0`, so only applications that import this subpath
need to install it ([ADR-0021](../../decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md)).

`tests/architecture/graphql.spec.ts` keeps both boundaries: no source file outside `src/transport/graphql`
imports `graphql` or this subpath, and the folder imports only `graphql`, Node built-ins, its own files and the
`domain`, `application` and `transport` layers.

## Components (C4 level 3)

```mermaid
flowchart TB
    resolver["Application resolver or error hook"]
    subgraph gql["transport/graphql (subpath)"]
        crit["toCriteria"]
        pag["toPagination"]
        err["toGraphQLError"]
    end
    criteria["Criteria (domain)"]
    registry["ErrorStatusRegistry (transport)"]
    lib["graphql package (peer)"]

    resolver --> crit
    resolver --> pag
    resolver --> err
    crit --> pag
    crit --> criteria
    err --> registry
    err --> lib
```

| Component | Responsibility | Code |
|---|---|---|
| `toCriteria` | Builds a `Criteria` from query arguments ([querying](../querying/README.md)) | `src/transport/graphql/criteria-input.ts:toCriteria` |
| `IGraphQLCriteriaInput` | Shape of those arguments, with `IGraphQLFilterInput` and `IGraphQLSortInput` | `src/transport/graphql/criteria-input.ts` |
| `toPagination` | Turns pagination arguments into `IPagination` ([querying](../querying/README.md)) | `src/transport/graphql/pagination-input.ts:toPagination` |
| `toGraphQLError` | Maps a thrown value to a `GraphQLError`; the caller must pass an `ErrorStatusRegistry` ([errors](../errors/README.md)) | `src/transport/graphql/graphql-error.ts:toGraphQLError` |

The TypeScript input interfaces do not define a GraphQL schema: the application declares its own input types.

## Depends on / used by

- Uses: `graphql`, `Criteria` and its parts from `domain`, the kit's exception base classes, and
  `ErrorStatusRegistry` and `InvalidRequestException` from `transport`.
- Used by: the application's GraphQL layer. On the client side, `presentation` reads the errors back without
  importing this subpath ([errors](../errors/README.md)); `tests/contracts/graphql-error.spec.ts` keeps the two
  sides in step.

## See also

[Querying](../querying/README.md) · [Errors](../errors/README.md) · [MCP](../mcp/README.md) · ADRs:
[0020](../../decisions/0020-transport-and-presentation-edges.md) (edges),
[0021](../../decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) (subpaths and optional peers)
