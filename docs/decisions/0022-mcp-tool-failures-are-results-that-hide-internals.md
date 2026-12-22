# ADR-0022: An MCP tool failure is a result that hides internals

- **Status:** Accepted
- **Date:** 2026-12-22

## Decision

| What | Decision |
|------|----------|
| A tool fails | `tools/call` answers a result with `isError: true` and one text content: the JSON of `{ code, status, message }` |
| Which message | The rule of `toProblemDetails` and `toGraphQLError`: below 500 the exception message, from 500 on a generic one. The status comes from an `ErrorStatusRegistry` ([ADR-0006](0006-http-status-comes-from-a-per-context-registry.md)) |
| Anything that is not a kit exception | Code `INTERNAL_ERROR`, status 500, generic message. Its own `code`, `data`, stack and cause never reach the client, even when it is an `McpError` of the SDK |
| Unknown tool | A JSON-RPC error `-32602` (invalid params) that names the tool |

## Context

`registerMcpTools` let every error reach the MCP SDK, which sent its message, integer `code` and `data` to the client. A failed database connection could show its connection string ([#116](https://github.com/JSisques/ddd-kit/issues/116)). [ADR-0021](0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md) did not say what MCP should do.

The MCP specification separates protocol errors from tool execution errors. The second kind travels in the result, so the model can read it and correct its call. An unknown tool is a protocol error, and the client is the one at fault, so `-32603` (internal error) was the wrong code.

## Consequences

- `callTool` no longer rejects when a tool fails: callers check `isError`.
- `registerMcpTools` takes an optional `ErrorStatusRegistry`. Without one it uses the statuses of the kit, so the message of a context exception stays hidden until its code is registered.
- The `/mcp` subpath now imports the error mapping of `transport`.
- The bridge does not log what it hides. A bus middleware ([ADR-0014](0014-buses-take-middleware-and-carry-an-execution-context.md)) sees the original error of a handler, but not one thrown by the tool's own `createMessage` or `serializeResult`: those have to record it themselves.
