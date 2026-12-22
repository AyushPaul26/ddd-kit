---
title: Errors — flows
owner: Javier Plaza Sisqués
sources:
  - src/transport/errors/**
  - src/transport/validation/**
  - src/transport/graphql/graphql-error.ts
  - src/transport/mcp/mcp-error.ts
  - src/transport/mcp/server-bridge.ts
  - src/presentation/errors/**
  - tests/contracts/problem-details.spec.ts
  - tests/contracts/graphql-error.spec.ts
verified: 6408c30
status: current
---

# Flows

In the REST flows the application's HTTP framework sends the body `toProblemDetails` built; the kit ships no HTTP server ([ADR-0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md)). None of the error mappings retries anything. What may be retried is in the [error catalog](../../operations/errors.md).

## Thrown exception to HTTP body to client

```mermaid
sequenceDiagram
    autonumber
    participant H as Handler (application)
    participant F as Framework glue (application)
    participant R as ErrorStatusRegistry
    participant C as Client (presentation)
    H-->>F: throws DomainException or ApplicationException
    F->>F: toProblemDetails(error, { registry, instance })
    F->>R: statusOf(error.code)
    alt code registered, status < 500
        R-->>F: 400 / 404 / 409 ...
        F-->>C: status, PROBLEM_JSON_MEDIA_TYPE, body (detail = error.message)
    else code known but unregistered
        R-->>F: 500
        F-->>C: 500, body (detail = "An unexpected error occurred.", code kept)
    else not a kit exception
        F-->>C: 500, body (code = INTERNAL_ERROR, detail hidden)
    end
    C->>C: toProblemDetailsError(body, responseStatus)
    Note over C: ProblemDetailsError with code, fieldErrors, formErrors
```

| Step | Rule | Code |
|---|---|---|
| Known exception | `error instanceof DomainException \|\| error instanceof ApplicationException` decides `code = error.code` | `src/transport/errors/problem-details.ts:toProblemDetails` |
| Status | `registry.statusOf(code)`; `UNREGISTERED_STATUS = 500` when the code is absent | `src/transport/errors/error-status-registry.ts` |
| Foreign throw | `code = INTERNAL_ERROR`, status `500`, no registry lookup | `problem-details.ts` |
| Detail | `error.message` only when the status is below 500 | `problem-details.ts` |
| Sending | `reply.status(problem.status).type(PROBLEM_JSON_MEDIA_TYPE).send(problem)` | README, "Transport" |
| Reading back | `toProblemDetailsError(JSON.parse(body), response.status)` | `src/presentation/errors/problem-details-error.ts` |

## Validation failure

When the glue calls `validateInput` before dispatching, a failure means nothing is written. It reports every schema issue, not only the first ([ADR-0007](../../decisions/0007-input-is-validated-through-standard-schema.md)).

```mermaid
sequenceDiagram
    autonumber
    participant F as Framework glue
    participant V as validateInput
    participant S as Standard Schema (Zod, Valibot...)
    participant P as toProblemDetails
    participant C as Client
    F->>V: validateInput(schema, request.body)
    V->>S: schema['~standard'].validate(input)
    alt valid
        S-->>V: { value }
        V-->>F: typed output (StandardOutput)
    else issues
        S-->>V: { issues }
        V-->>F: throws InvalidRequestException (one issue per schema issue)
        F->>P: toProblemDetails(error, { registry })
        P-->>F: 400, code INVALID_REQUEST, errors[] with pointer + detail
        F-->>C: body
        C->>C: ProblemDetailsError.fieldErrors / formErrors
    end
```

Pointers: `#/sku`, `#/items/0/sku` for a nested field or array item; `#` for an issue without a path (the whole body), which the client puts in `formErrors`. Keys are escaped RFC 6901 (`~0`, `~1`) then percent-encoded, and decoded back in `fieldOfPointer` (`src/transport/validation/validate-input.spec.ts`, `src/presentation/errors/problem-details-error.spec.ts`). A query-parameter issue uses `parameter` instead of `pointer` (`IRequestIssue`), as the contract test shows with `pageSize`.

## Unregistered code answers 500

A bounded context that throws its own exception without registering its code gets 500 with a hidden detail; the `code` stays in the body so it can be found in logs (`src/transport/errors/problem-details.spec.ts`, "hides the message of an unregistered exception behind a 500, and keeps its code").

```mermaid
flowchart LR
    e["OrderAlreadyShippedException<br/>code ORDER_ALREADY_SHIPPED"] --> t["toProblemDetails"]
    t --> r{"registry.statusOf"}
    r -->|"not registered"| s5["500, Internal Server Error,<br/>detail hidden, code kept"]
    r -->|"registered 422"| s2["422, Unprocessable Content,<br/>detail = message"]
```

> Inferred: this is deliberate (ADR-0006: a forgotten code "shows up in its tests instead of hiding a wrong status"), not a gap. A context that wants an unregistered code to be a 400 or 422 must register it at startup.

## GraphQL resolver

```mermaid
sequenceDiagram
    autonumber
    participant S as GraphQL server glue
    participant M as toGraphQLError
    participant C as Client
    S->>M: toGraphQLError(caught error, registry)
    alt GraphQLError with no foreign original error
        M-->>S: the same error
    else anything else
        M-->>S: GraphQLError with code and status
    end
    S-->>C: errors[] in the response
    C->>C: toProblemDetailsErrorFromGraphQL(body, responseStatus)
```

The application calls `toGraphQLError` where it catches, for example in a `formatError` hook. Queries rejected by `toCriteria` arrive as `INVALID_REQUEST` with field names such as `pagination.pageSize` (`tests/contracts/graphql-error.spec.ts`). Edge rules are in [Errors](README.md#graphql-and-mcp).

## MCP tool call

```mermaid
sequenceDiagram
    autonumber
    participant C as MCP client
    participant B as registerMcpTools handler
    participant R as McpToolRegistry
    C->>B: tools/call (name, arguments)
    alt unknown tool
        B-->>C: JSON-RPC error -32602
    else known tool
        B->>R: dispatch(name, arguments)
        alt success
            R-->>B: serialized result
            B-->>C: text content
        else anything thrown
            R-->>B: error
            B->>B: toMcpErrorResult(error, statuses)
            B-->>C: isError true, code, status, message
        end
    end
```

The bridge does not log what it hides. A bus middleware sees the original error of a handler, not one thrown by the tool's `createMessage` or `serializeResult` ([ADR-0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md)).

## Client with a non-problem body

`toProblemDetailsError` turns an unexpected body into an error instead of failing: a body that is not an object, or has no string `code` (a proxy 502 HTML page, `{ message: 'nope' }`), becomes `UNKNOWN_ERROR` with title `Unexpected response` and the response status (`src/presentation/errors/problem-details-error.ts`). A valid problem body without a numeric `status` falls back to the response status.

One case does throw: an issue `pointer` with invalid percent-encoding (`#/%`) makes `decodeURIComponent` raise `URIError` (`problem-details-error.ts:fieldOfPointer`). `toProblemDetails` with `validateInput` always encodes pointers, so this takes a body from another source.

## Partial failure

None: the mapping functions do no I/O and have no state to half-write. Build the registry at wiring time: a bad status (not an integer in 400-599) throws a `RangeError` at `register`, so it fails there rather than per request.

## Open questions

- Does the client retry `VERSION_CONFLICT` automatically, or is that left to each application? `TBD (owner: Javier Plaza Sisqués)`