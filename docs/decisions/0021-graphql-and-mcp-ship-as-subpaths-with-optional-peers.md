# ADR-0021: GraphQL and MCP ship as subpaths with optional peer dependencies

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| GraphQL | `@jsisques/ddd-kit/graphql`: `Criteria` and pagination inputs, and the mapping of the kit's exceptions to GraphQL errors |
| MCP | `@jsisques/ddd-kit/mcp`: a registry of MCP tools that dispatch commands and queries through the buses |
| Dependencies | `graphql` and the MCP SDK are optional `peerDependencies`. Importing the root or any other subpath installs nothing more |

## Context

`sisques-labs/nestjs-kit` shipped both, tied to NestJS modules, as subpath exports with optional peers. The owner chose the same packaging (2026-12-14). These are the first runtime dependencies of the kit, so they stay out of the core.

## Consequences

- `package.json` gains two subpath exports and two optional peers.
- The architecture test keeps the core layers from importing either subpath.
