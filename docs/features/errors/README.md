---
title: Errors — components
owner: Javier Plaza Sisqués
sources:
  - src/**/*.exception.ts
  - src/infrastructure/resilience/circuit-breaker.ts
  - src/infrastructure/resilience/timeout.ts
  - src/transport/errors/**
  - src/transport/validation/**
  - src/transport/graphql/graphql-error.ts
  - src/transport/mcp/mcp-error.ts
  - src/transport/mcp/server-bridge.ts
  - src/presentation/errors/**
verified: 6408c30
status: current
---

# Errors

How a failure travels from the code that raises it to the user: a typed exception with a stable `code` ([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)), mapped in `transport` to an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details body ([ADR-0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md)) whose status comes from a registry ([ADR-0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md)), and read back in `presentation` as a `ProblemDetailsError` ([ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)). The full list of codes and their statuses is in the [error catalog](../../operations/errors.md).

Main use cases:

- A value object or a repository fails with a `DomainException` subclass carrying its `CODE`.
- A bus or a handler fails with an `ApplicationException` subclass.
- `transport` validates a request with `validateInput` and answers 400 with every failing field.
- `transport` turns anything thrown into a Problem Details body with `toProblemDetails`.
- `toGraphQLError` maps anything thrown to a `GraphQLError` with `code` and `status` extensions.
- `registerMcpTools` turns the failure of an MCP tool into a result with `isError: true` that follows the same rules ([ADR-0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md)).
- A client turns a REST or GraphQL error response into a `ProblemDetailsError`, grouped per field for forms.

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph domain["domain"]
        de["DomainException (abstract)"]
        vo["Invalid*Exception, FieldIsRequiredException,<br/>InvalidFilterFieldException, VersionConflictException"]
        vo --> de
    end
    subgraph application["application"]
        ae["ApplicationException (abstract)"]
    end
    subgraph infra["infrastructure"]
        hs["Handler*, UnitOfWorkNotActive,<br/>CircuitOpen and Timeout exceptions"]
    end
    subgraph transport["transport"]
        ire["InvalidRequestException"]
        ue["UnauthenticatedException"]
        vi["validateInput + Standard Schema"]
        esr["ErrorStatusRegistry"]
        pd["toProblemDetails,<br/>PROBLEM_JSON_MEDIA_TYPE"]
        gql["toGraphQLError (graphql subpath)"]
        mcp["toMcpErrorResult (mcp subpath)"]
        ire --> ae
        ue --> ae
        vi -->|"throws"| ire
        pd -->|"statusOf(code)"| esr
        gql -->|"statusOf(code)"| esr
        mcp -->|"statusOf(code)"| esr
    end
    hs --> ae
    subgraph presentation["presentation"]
        pde["ProblemDetailsError"]
        tpe["toProblemDetailsError"]
        tpg["toProblemDetailsErrorFromGraphQL"]
        tpe --> pde
        tpg --> pde
    end
    pd -->|"RFC 9457 body"| tpe
    gql -->|"errors[] body"| tpg
```

| Component | Responsibility | Code |
|---|---|---|
| `DomainException<TCode>` | Abstract base of every domain failure: a typed `code`, an optional `cause`, `name` set to the subclass. No HTTP knowledge | `src/domain/value-objects/domain.exception.ts` |
| `ApplicationException<TCode>` | Same shape for application failures (a missing handler, a forbidden use case) | `src/application/exceptions/application.exception.ts` |
| `ErrorStatusRegistry` | Maps an exception `code` to an HTTP status (400-599). Starts with the kit's codes; a context adds or overrides | `src/transport/errors/error-status-registry.ts` |
| Infrastructure exceptions | `ApplicationException` subclasses for bus wiring, unit of work, circuit breaker and timeout; see the [error catalog](../../operations/errors.md) | `src/infrastructure/buses/`, `persistence/`, `resilience/` |
| `InvalidRequestException` | An `ApplicationException` carrying every problem of a request as `issues` (`detail`, `pointer`, `parameter`) | `src/transport/errors/invalid-request.exception.ts` |
| `UnauthenticatedException` | An `ApplicationException` for a missing or rejected token, answered as 401. Its message is fixed; the reason stays in `cause` | `src/transport/auth/unauthenticated.exception.ts` |
| `validateInput` | Runs any [Standard Schema](https://standardschema.dev/) v1 schema (sync or async); on issues, throws `InvalidRequestException` with a JSON Pointer per field | `src/transport/validation/validate-input.ts` |
| `toProblemDetails` | Builds the RFC 9457 body (`IProblemDetails`) from anything thrown | `src/transport/errors/problem-details.ts` |
| `PROBLEM_JSON_MEDIA_TYPE` | `application/problem+json`, the media type to send | `src/transport/errors/problem-json-media-type.constants.ts` |
| `toGraphQLError` | The GraphQL counterpart of `toProblemDetails` | `src/transport/graphql/graphql-error.ts` |
| `toMcpErrorResult` | The MCP counterpart, used by `registerMcpTools`; internal, not exported by the subpath | `src/transport/mcp/mcp-error.ts`, `server-bridge.ts` |
| `toProblemDetailsErrorFromGraphQL` | Reads a parsed GraphQL error body into the same `ProblemDetailsError` | `src/presentation/errors/graphql-response-error.ts` |
| `toProblemDetailsError` | Reads a parsed error body into a `ProblemDetailsError`; anything without a string `code` becomes `UNKNOWN_ERROR` | `src/presentation/errors/problem-details-error.ts` |
| `ProblemDetailsError` | An `Error` with `code`, `issues`, `fieldErrors` (per field, for forms) and `formErrors` | `src/presentation/errors/problem-details-error.ts` |

## The static CODE pattern

Both bases take their code as a type argument, and each subclass declares it once:

```ts
export class InvalidUuidException extends DomainException<typeof InvalidUuidException.CODE> {
  static readonly CODE = 'INVALID_UUID';
  constructor(reason: string) {
    super(InvalidUuidException.CODE, `Invalid UUID: ${reason}`);
  }
}
```

(`src/domain/value-objects/uuid/invalid-uuid.exception.ts`.) So `error.code` is typed as the literal `'INVALID_UUID'` and callers compare against `InvalidUuidException.CODE` instead of a string (README, "Domain"). The base constructor sets `this.name` from `new.target.name` and forwards `options.cause` to `Error`. The set of codes stays open: every bounded context adds its own.

> Inferred: the kit keeps no central list of codes on purpose; only the HTTP statuses are centralised, in `ErrorStatusRegistry` ([ADR-0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md)).

## Problem Details body

`toProblemDetails(error, { registry, instance?, typeFor? })` returns an `IProblemDetails`:

| Member | Rule | Code |
|---|---|---|
| `status` | `registry.statusOf(code)` for a `DomainException`/`ApplicationException`; `500` for anything else | `problem-details.ts:toProblemDetails` |
| `code` | The exception `code`, or `INTERNAL_ERROR` for anything else thrown | `internal-error-code.constants.ts:INTERNAL_ERROR_CODE` |
| `title` | Status phrase from a fixed table (`Bad Request`, `Conflict`, ...); `HTTP <status>` when the status is not in the table | `problem-details.ts:STATUS_TITLES` |
| `detail` | The exception message below 500; `An unexpected error occurred.` from 500 on, so internals do not leak | `problem-details.ts` |
| `type` | `typeFor?.(code)` when given, else `about:blank` | `problem-details.ts` |
| `instance` | Included only when provided, usually the request path | `problem-details.ts` |
| `errors` | Only for `InvalidRequestException`: its `issues`, whatever its status | `problem-details.ts` |

`ErrorStatusRegistry.register(code, status)` throws a `RangeError` when the status is not an integer in 400-599; an unregistered code answers 500 with its message hidden (`src/transport/errors/problem-details.spec.ts`).

> Inferred: the `typeFor` hook exists so each context can publish a documentation URI per code; the kit ships no such mapping.

## Validation

`validateInput(schema, input)` awaits `schema['~standard'].validate(input)` and returns the typed output (`StandardOutput<TSchema>`), or throws `InvalidRequestException` with one issue per schema issue: `pointer` is `#` when the issue has no path, otherwise `#/` plus each key RFC 6901-escaped (`~0`, `~1`) and percent-encoded (`src/transport/validation/validate-input.ts:toRequestIssue`). The schema types are a copy of the [Standard Schema](https://standardschema.dev/) v1 spec, so the kit has no runtime dependency on a validator (`src/transport/validation/standard-schema.ts`). Domain rules are still checked later by the value objects ([ADR-0007](../../decisions/0007-input-is-validated-through-standard-schema.md)).

## GraphQL and MCP

All three edges take the status from an `ErrorStatusRegistry`, keep the exception message below 500, send `An unexpected error occurred.` from 500 on, and report anything that is not a kit exception as `INTERNAL_ERROR` with 500. The subpaths and their optional peers are described in [graphql](../graphql/README.md) and [mcp](../mcp/README.md).

| Edge | Shape | Invalid request issues | Code |
|---|---|---|---|
| GraphQL | `GraphQLError` with `extensions: { code, status }` | `extensions.errors`, below 500 only | `graphql-error.ts:toGraphQLError` |
| MCP | Tool result with `isError: true`; one text content holding the JSON of `{ code, status, message }` | not sent | `mcp-error.ts:toMcpErrorResult` |

`toGraphQLError` also has these rules:

- An error graphql-js wrapped is mapped from its innermost original error and keeps its path and locations.
- A `GraphQLError` that wraps no other kind of error is returned unchanged. Its message reaches the client, and the kit adds no `code` or `status`.
- The mapped error keeps the source as a non-enumerable `cause` for server logs, and leaves `originalError` undefined so GraphQL Yoga and Envelop do not mask it.

On MCP, an unknown tool is not a tool result: the server answers the JSON-RPC error `-32602`. `registerMcpTools` defaults to `new ErrorStatusRegistry()`, so pass your own to register the codes of your contexts.

## Client side

`toProblemDetailsError(body, responseStatus)` reads the parsed JSON body: a body with a string `code` becomes a `ProblemDetailsError`; anything else becomes code `UNKNOWN_ERROR` with the response status. It groups the `errors` issues by field: `parameter` wins, else the pointer becomes a dotted path (`#/items/0/sku` -> `items.0.sku`, `#` -> empty, so the issue goes to `formErrors`) (`problem-details-error.ts:fieldOfPointer`). Malformed entries of `errors` are skipped.

`toProblemDetailsErrorFromGraphQL(body, responseStatus)` takes `code`, `status` and `detail` from the first error of the `errors` array, with `title` `Error` and `type` `about:blank`. Its `issues` are `extensions.errors` followed by the remaining GraphQL errors, whose response `path` becomes the field. Without a string `extensions.code` on the first error the result is `UNKNOWN_ERROR` (`graphql-response-error.ts`; contract test `tests/contracts/graphql-error.spec.ts`).

The contract test `tests/contracts/problem-details.spec.ts` round-trips a thrown exception through JSON and back, since `transport` and `presentation` cannot import each other.

## Depends on / used by

- Uses: the Standard Schema types copied in `src/transport/validation/standard-schema.ts`; the optional peers `graphql` and `@modelcontextprotocol/sdk`, only in their subpaths.
- Used by: query parsing and GraphQL inputs, which raise `InvalidRequestException` ([querying](../querying/README.md)).
- Used by: every bounded context (value objects, handlers, and the HTTP framework glue of each application, which sends the body).

## See also

[Flows](flows.md) · [Error catalog](../../operations/errors.md) · [Resilience](../resilience/README.md) · [Observability](../observability/README.md) · ADRs: [0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md), [0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md), [0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md), [0007](../../decisions/0007-input-is-validated-through-standard-schema.md), [0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md), [0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md)

No `data.md` or `states.md`: exceptions are thrown and discarded, they are not persisted and have no lifecycle.

## Open questions

- Should a context publish a `type` URI per code through `typeFor`, and if so under what convention? `TBD (owner: Javier Plaza Sisqués)`
- None of the error mappings logs. Who records the hidden detail of a 500, and should that use the `ILogger` port ([observability](../observability/README.md))? `TBD (owner: Javier Plaza Sisqués)`
- Should an MCP tool result carry the issues of an invalid request, as REST and GraphQL do? [ADR-0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md) fixes the text to `{ code, status, message }`. `TBD (owner: Javier Plaza Sisqués)`