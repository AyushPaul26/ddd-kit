---
title: MCP — overview
owner: Javier Plaza Sisqués
sources:
  - src/transport/mcp/**
  - package.json
  - tests/architecture/mcp.spec.ts
verified: 6408c30
status: current
---

# MCP

`@jsisques/ddd-kit/mcp` exposes an application's commands and queries as tools of a Model Context Protocol
(MCP) server. The application creates the MCP SDK `Server` with the `tools` capability and connects its
transport.

Main use cases:

- The application registers one tool per command or query it wants to expose.
- An MCP client lists the tools (`tools/list`) and calls one (`tools/call`), which reaches the
  [buses](../messaging/README.md).

## Entry point and peer dependency

The subpath resolves to `dist/transport/mcp/index.js` (`package.json` `exports`). Neither the root nor
`@jsisques/ddd-kit/transport` re-exports it.

`@modelcontextprotocol/sdk` is an optional peer dependency, `^1.32.3`, so only applications that import this
subpath need to install it ([ADR-0021](../../decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md)).

`tests/architecture/mcp.spec.ts` keeps both boundaries: no source file outside `src/transport/mcp` imports the
SDK or this subpath, and the folder imports only the SDK, Node built-ins, its own files, `domain`,
`application` and `transport/errors`.

## Components (C4 level 3)

```mermaid
flowchart TB
    client["MCP client"]
    server["SDK Server (peer)"]
    subgraph mcp["transport/mcp (subpath)"]
        bridge["registerMcpTools"]
        reg["McpToolRegistry"]
        err["toMcpErrorResult"]
    end
    tool["IMcpTool (application)"]
    buses["ICommandBus / IQueryBus"]
    statuses["ErrorStatusRegistry"]

    client --> server
    bridge -->|sets request handlers| server
    bridge --> reg
    bridge --> err
    reg --> tool
    reg --> buses
    err --> statuses
```

| Component | Responsibility | Code |
|---|---|---|
| `IMcpTool` | A tool the application writes: name, description, how to build the command or query from the arguments, and optionally how to serialize the result | `src/transport/mcp/tool-registry.ts:IMcpTool` |
| `McpToolRegistry` | Holds the tools, rejects a blank or repeated name, and dispatches a `Command` to the command bus and anything else to the query bus | `src/transport/mcp/tool-registry.ts:McpToolRegistry` |
| `IMcpToolInfo` | What `list()` returns per tool: name and description | `src/transport/mcp/tool-registry.ts:IMcpToolInfo` |
| `registerMcpTools` | Sets the `tools/list` and `tools/call` handlers on the SDK `Server`; without a status registry it uses the kit's own codes | `src/transport/mcp/server-bridge.ts:registerMcpTools` |
| `toMcpErrorResult` | Maps a thrown value to a result with `isError: true` ([errors](../errors/README.md)) | `src/transport/mcp/mcp-error.ts:toMcpErrorResult` |

## Input

`tools/list` advertises every tool with the input schema `{ type: 'object' }`, so a client learns nothing about
a tool's arguments beyond its description. The bridge does not validate them: `createMessage` receives them as
`unknown` (an empty object when the call has none) and has to check them itself. It is synchronous, so it
cannot await `validateInput` (`src/transport/validation/validate-input.ts`).

## Depends on / used by

- Uses: the MCP SDK, the [command and query buses](../messaging/README.md), and `ErrorStatusRegistry` from
  `transport`.
- Used by: applications that serve MCP.

## See also

[Flows](flows.md) · [Errors](../errors/README.md) · [GraphQL](../graphql/README.md) · ADRs:
[0021](../../decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) (subpaths and optional peers),
[0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md) (tool failures)

## Open questions

- A tool cannot declare an input schema or validate asynchronously. Should `IMcpTool` allow it?
  `TBD (owner: Javier Plaza Sisqués)`
- The registry dispatches without an execution context, and the bridge authenticates nothing. How should a tool
  call get its user and tenant? `TBD (owner: Javier Plaza Sisqués)`
- An `InvalidRequestException` reaches the client without its issues, only its message. Should the result carry
  them, so the model can correct its call? `TBD (owner: Javier Plaza Sisqués)`
