---
title: Errors — components
owner: Javier Plaza Sisqués
sources:
  - src/domain/value-objects/domain.exception.ts
  - src/domain/**/invalid-*.exception.ts
  - src/domain/**/field-is-required.exception.ts
  - src/domain/repositories/version-conflict.exception.ts
  - src/application/exceptions/application.exception.ts
  - src/infrastructure/buses/*.exception.ts
  - src/transport/auth/unauthenticated.exception.ts
  - src/transport/errors/**
  - src/transport/validation/**
  - src/presentation/errors/**
verified: 4794b3d
status: current
---

# Errors

How a failure travels from the code that raises it to the user: a typed exception with a stable `code` ([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)), mapped in `transport` to an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) Problem Details body ([ADR-0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md)) whose status comes from a registry ([ADR-0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md)), and read back in `presentation` as a `ProblemDetailsError` ([ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)). The full list of codes and their statuses is in the [error catalog](../../operations/errors.md).

Main use cases:

- A value object or a repository fails with a `DomainException` subclass carrying its `CODE`.
- A bus or a handler fails with an `ApplicationException` subclass.
- `transport` validates a request with `validateInput` and answers 400 with every failing field.
- `transport` turns anything thrown into a Problem Details body with `toProblemDetails`.
- `registerMcpTools` turns the failure of an MCP tool into a result with `isError: true` that follows the same rules ([ADR-0022](../../decisions/0022-mcp-tool-failures-are-results-that-hide-internals.md)).
- A client turns an error response into a `ProblemDetailsError` with `toProblemDetailsError`, grouped per field for forms.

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
        hs["HandlerNotFoundException,<br/>HandlerAlreadyRegisteredException"]
        hs --> ae
    end
    subgraph transport["transport"]
        ire["InvalidRequestException"]
        ue["UnauthenticatedException"]
        vi["validateInput + Standard Schema"]
        esr["ErrorStatusRegistry"]
        pd["toProblemDetails,<br/>PROBLEM_JSON_MEDIA_TYPE"]
        ire --> ae
        ue --> ae
        vi -->|"throws"| ire
        pd -->|"statusOf(code)"| esr
    end
    subgraph presentation["presentation"]
        pde["ProblemDetailsError"]
        tpe["toProblemDetailsError"]
        tpe --> pde
    end
    pd -->|"RFC 9457 body"| pde
```

| Component | Responsibility | Code |
|---|---|---|
| `DomainException<TCode>` | Abstract base of every domain failure: a typed `code`, an optional `cause`, `name` set to the subclass. No HTTP knowledge | `src/domain/value-objects/domain.exception.ts` |
| `ApplicationException<TCode>` | Same shape for application failures (a missing handler, a forbidden use case) | `src/application/exceptions/application.exception.ts` |
| `ErrorStatusRegistry` | Maps an exception `code` to an HTTP status (400-599). Starts with the kit's codes; a context adds or overrides | `src/transport/errors/error-status-registry.ts` |
| `InvalidRequestException` | An `ApplicationException` carrying every problem of a request as `issues` (`detail`, `pointer`, `parameter`) | `src/transport/errors/invalid-request.exception.ts` |
| `UnauthenticatedException` | An `ApplicationException` for a missing or rejected token, answered as 401. Its message is fixed; the reason stays in `cause` | `src/transport/auth/unauthenticated.exception.ts` |
| `validateInput` | Runs any [Standard Schema](https://standardschema.dev/) v1 schema (sync or async); on issues, throws `InvalidRequestException` with a JSON Pointer per field | `src/transport/validation/validate-input.ts` |
| `toProblemDetails` | Builds the RFC 9457 body (`IProblemDetails`) from anything thrown | `src/transport/errors/problem-details.ts` |
| `PROBLEM_JSON_MEDIA_TYPE` | `application/problem+json`, the media type to send | `src/transport/errors/problem-details.ts` |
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
| `code` | The exception `code`, or `INTERNAL_ERROR` for anything else thrown | `problem-details.ts:INTERNAL_ERROR_CODE` |
| `title` | Status phrase from a fixed table (`Bad Request`, `Conflict`, ...); `HTTP <status>` when the status is not in the table | `problem-details.ts:STATUS_TITLES` |
| `detail` | The exception message below 500; `An unexpected error occurred.` from 500 on, so internals do not leak | `problem-details.ts` |
| `type` | `typeFor?.(code)` when given, else `about:blank` | `problem-details.ts` |
| `instance` | Included only when provided, usually the request path | `problem-details.ts` |
| `errors` | Only for `InvalidRequestException`: its `issues` | `problem-details.ts` |

`ErrorStatusRegistry.register(code, status)` throws a `RangeError` when the status is not an integer in 400-599; an unregistered code answers 500 with its message hidden (`src/transport/errors/problem-details.spec.ts`).

> Inferred: the `typeFor` hook exists so each context can publish a documentation URI per code; the kit ships no such mapping.

## Validation

`validateInput(schema, input)` awaits `schema['~standard'].validate(input)` and returns the typed output (`StandardOutput<TSchema>`), or throws `InvalidRequestException` with one issue per schema issue: `pointer` is `#` when the issue has no path, otherwise `#/` plus each key RFC 6901-escaped (`~0`, `~1`) and percent-encoded (`src/transport/validation/validate-input.ts:toRequestIssue`). The schema types are a copy of the [Standard Schema](https://standardschema.dev/) v1 spec, so the kit has no runtime dependency on a validator (`src/transport/validation/standard-schema.ts`). Domain rules are still checked later by the value objects ([ADR-0007](../../decisions/0007-input-is-validated-through-standard-schema.md)).

## Client side

`toProblemDetailsError(body, responseStatus)` reads the parsed JSON body: a body with a string `code` becomes a `ProblemDetailsError`; anything else becomes code `UNKNOWN_ERROR` with the response status. It groups the `errors` issues by field: `parameter` wins, else the pointer becomes a dotted path (`#/items/0/sku` -> `items.0.sku`, `#` -> empty, so the issue goes to `formErrors`) (`problem-details-error.ts:fieldOfPointer`). Malformed entries of `errors` are skipped. The contract test `tests/contracts/problem-details.spec.ts` round-trips a thrown exception through JSON and back, since `transport` and `presentation` cannot import each other.

## Depends on / used by

- Uses: nothing external; only the Standard Schema types copied in `src/transport/validation/standard-schema.ts`.
- Used by: every bounded context (value objects, handlers, and the HTTP framework glue of each application, which sends the body).

## See also

[Flows](flows.md) · [Error catalog](../../operations/errors.md) · ADRs: [0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md), [0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md), [0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md), [0007](../../decisions/0007-input-is-validated-through-standard-schema.md), [0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)

No `data.md` or `states.md`: exceptions are thrown and discarded, they are not persisted and have no lifecycle.

## Open questions

- Should a context publish a `type` URI per code through `typeFor`, and if so under what convention? `TBD (owner: Javier Plaza Sisqués)`
- Should the kit ship a ready-made `ErrorStatusRegistry` for an application that has no contexts of its own yet? `TBD (owner: Javier Plaza Sisqués)`
- Who logs the hidden detail of a 500, the framework glue or a future `ILogger` port? The kit does not log. `TBD (owner: Javier Plaza Sisqués)`