---
title: Errors — flows
owner: Javier Plaza Sisqués
sources:
  - src/transport/errors/**
  - src/transport/validation/**
  - src/presentation/errors/**
  - tests/contracts/problem-details.spec.ts
verified: 4794b3d
status: current
---

# Flows

Every flow ends at the application's HTTP framework, which sends the body `toProblemDetails` built; the kit ships no HTTP server ([ADR-0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md)). There are no retries in the kit: a client may retry only what the [error catalog](../../operations/errors.md) marks as retryable.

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

`validateInput` throws before any command is dispatched, so nothing is written. It reports every schema issue, not only the first ([ADR-0007](../../decisions/0007-input-is-validated-through-standard-schema.md)).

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

## Client with a non-problem body

`toProblemDetailsError` never fails: a body that is not an object, or has no string `code` (a proxy 502 HTML page, `{ message: 'nope' }`), becomes `UNKNOWN_ERROR` with title `Unexpected response` and the response status (`src/presentation/errors/problem-details-error.ts`). A valid problem body without a numeric `status` falls back to the response status.

## Partial failure

None: `toProblemDetails` is a pure function over the thrown value and the registry, with no I/O and no state to half-write. The registry is built once at wiring time; a bad status (not an integer in 400-599) throws a `RangeError` at `register`, so it fails at start-up rather than per request.

## Open questions

- Where should the hidden detail of a 500 be logged? The kit ships no logging here. `TBD (owner: Javier Plaza Sisqués)`
- Does the client retry `VERSION_CONFLICT` automatically, or is that left to each application? `TBD (owner: Javier Plaza Sisqués)`