---
title: Error catalog
owner: Javier Plaza Sisqués
sources:
  - src/**/*.exception.ts
  - src/domain/value-objects/**/*.value-object.ts
  - src/domain/builders/builder.ts
  - src/domain/querying/filter-field-registry/**
  - src/infrastructure/buses/in-memory-command-bus.ts
  - src/infrastructure/buses/in-memory-query-bus.ts
  - src/infrastructure/persistence/in-memory-event-store.ts
  - src/infrastructure/persistence/in-memory-unit-of-work.ts
  - src/infrastructure/repositories/in-memory-write-repository.ts
  - src/infrastructure/resilience/circuit-breaker.ts
  - src/infrastructure/resilience/timeout.ts
  - src/infrastructure/messaging/retry-policy.ts
  - src/transport/errors/**
  - src/transport/validation/validate-input.ts
  - src/transport/querying/parse-criteria.ts
  - src/transport/graphql/criteria-input.ts
  - src/transport/graphql/pagination-input.ts
  - src/presentation/errors/**
verified: 6408c30
status: current
---

# Error catalog

Every exception class the kit ships, its `CODE`, where it is raised and the HTTP status of the default `ErrorStatusRegistry` (`src/transport/errors/error-status-registry.ts:KIT_STATUSES`). The registry rules are in [ADR-0006](../decisions/0006-http-status-comes-from-a-per-context-registry.md); how a code reaches the client over REST, GraphQL and MCP is in [Errors](../features/errors/README.md).

The sections are grouped by the layer (and subpath export) that ships each class. There are 33 codes: 28 registered in `KIT_STATUSES` and 5 that answer 500 because they are not. A context can override any of them.

## Retries

- `VERSION_CONFLICT`: the caller reloads and retries, or gives up (`version-conflict.exception.ts`).
- `TIMEOUT`: the `Timeout` source comment shows it wrapped in `RetryPolicy`, one time budget per attempt (`timeout.ts`).
- `RetryPolicy` does not look at the code: it retries whatever its `work` throws, up to `maxAttempts` (`src/infrastructure/messaging/retry-policy.ts:execute`; see [messaging](../features/messaging/README.md)).
- `INVALID_REQUEST`, `UNAUTHENTICATED`: not worth repeating unchanged; the request or the token must change.
- `HANDLER_NOT_FOUND`, `UNIT_OF_WORK_NOT_ACTIVE`: wiring mistakes, to be fixed in code.
- Every other code: `TBD (owner: Javier Plaza Sisqués)`; no source says.

## Domain (`@jsisques/ddd-kit/domain`)

All extend the abstract `DomainException`, which has no code of its own.

| Class | CODE | Cause | Raised in | HTTP |
|---|---|---|---|---|
| `FieldIsRequiredException` | `FIELD_IS_REQUIRED` | a builder got `null` or `undefined` for a required field; carries `field` | `src/domain/builders/builder.ts` | 400 |
| `InvalidBooleanException` | `INVALID_BOOLEAN` | value not a boolean | `src/domain/value-objects/boolean/boolean.value-object.ts` | 400 |
| `InvalidColorException` | `INVALID_COLOR` | empty, or neither hex (`#fff`, `#ffffff`), `rgb(r,g,b)`, `hsl(h,s%,l%)`, nor one of the fixed named colors | `src/domain/value-objects/color/color.value-object.ts` | 400 |
| `InvalidDateException` | `INVALID_DATE` | invalid Date, before `min`, after `max`; bad bounds | `src/domain/value-objects/date/date.value-object.ts` | 400 |
| `InvalidDimensionsException` | `INVALID_DIMENSIONS` | a missing or non-finite dimension, one not greater than 0, outside `min`/`max`, or against `allowDecimals`/`precision`; missing or unknown unit | `src/domain/value-objects/dimensions/dimensions.value-object.ts` | 400 |
| `InvalidEmailException` | `INVALID_EMAIL` | empty, malformed, more than 254 characters, or a local part over 64 characters | `src/domain/value-objects/email/email.value-object.ts` | 400 |
| `InvalidEnumException` | `INVALID_ENUM` | empty or duplicated allowed values, or a value not in the list | `src/domain/value-objects/enum/enum.value-object.ts` | 400 |
| `InvalidFilenameException` | `INVALID_FILENAME` | empty, more than 255 characters, `.` or `..`, or path separators / control characters | `src/domain/value-objects/filename/filename.value-object.ts` | 400 |
| `InvalidHexException` | `INVALID_HEX` | empty, or not a hexadecimal string | `src/domain/value-objects/hex/hex.value-object.ts` | 400 |
| `InvalidIpException` | `INVALID_IP` | empty, or neither IPv4 (octets <= 255, no leading zeros) nor IPv6 | `src/domain/value-objects/ip/ip.value-object.ts` | 400 |
| `InvalidJsonException` | `INVALID_JSON` | not a JSON object, empty when `allowEmpty: false`, or a depth, required-keys, allowed-keys or schema violation | `src/domain/value-objects/json/json.value-object.ts` | 400 |
| `InvalidLengthUnitException` | `INVALID_LENGTH_UNIT` | not one of the five `LENGTH_UNITS` (case-sensitive) | `src/domain/value-objects/length-unit/length-unit.value-object.ts` | 400 |
| `InvalidLocaleException` | `INVALID_LOCALE` | length outside 2-10, not a two-letter language with an optional region, or unknown to the runtime's `Intl` | `src/domain/value-objects/locale/locale.value-object.ts` | 400 |
| `InvalidMimeTypeException` | `INVALID_MIME_TYPE` | empty, more than 255 characters, or not of the form `type/subtype` | `src/domain/value-objects/mime-type/mime-type.value-object.ts` | 400 |
| `InvalidNumberException` | `INVALID_NUMBER` | not finite, not an integer when required, out of `[min, max]`; bad bounds | `src/domain/value-objects/number/number.value-object.ts` | 400 |
| `InvalidNumericRangeException` | `INVALID_NUMERIC_RANGE` | a bound that is not finite, or `min` greater than `max` | `src/domain/value-objects/numeric-range/numeric-range.value-object.ts` | 400 |
| `InvalidPhoneException` | `INVALID_PHONE` | after normalization, not E.164-style (`^\+[1-9]\d{1,14}$`) or fewer than 7 digits | `src/domain/value-objects/phone/phone.value-object.ts` | 400 |
| `InvalidPhoneCodeException` | `INVALID_PHONE_CODE` | after normalization, length outside 2-5, not `^\+[1-9]\d{0,3}$`, or not in the fixed allowlist | `src/domain/value-objects/phone-code/phone-code.value-object.ts` | 400 |
| `InvalidSlugException` | `INVALID_SLUG` | empty or only hyphens, more than 100 characters, invalid characters, or a leading/trailing hyphen | `src/domain/value-objects/slug/slug.value-object.ts` | 400 |
| `InvalidStringException` | `INVALID_STRING` | not a string, wrong length, pattern mismatch; bad length bounds | `src/domain/value-objects/string/string.value-object.ts` | 400 |
| `InvalidTimezoneException` | `INVALID_TIMEZONE` | length outside 2-50, or not an IANA zone known to the runtime's `Intl` (case-sensitive) | `src/domain/value-objects/timezone/timezone.value-object.ts` | 400 |
| `InvalidUrlException` | `INVALID_URL` | empty, or does not start with `http` | `src/domain/value-objects/url/url.value-object.ts` | 400 |
| `InvalidUuidException` | `INVALID_UUID` | not a well-formed UUID, wrong version, or a bad `version` option | `src/domain/value-objects/uuid/uuid.value-object.ts` | 400 |
| `InvalidVectorException` | `INVALID_VECTOR` | not a non-empty array of finite numbers, wrong number of dimensions, vectors of different dimensions, or a zero vector where not allowed | `src/domain/value-objects/vector/vector.value-object.ts` | 400 |
| `InvalidFilterFieldException` | `INVALID_FILTER_FIELD` | `FilterFieldRegistry` does not know the field, or the operator is not allowed on it. `parseCriteria` reports this as `INVALID_REQUEST` | `src/domain/querying/filter-field-registry/filter-field-registry.ts` | 400 |
| `VersionConflictException` | `VERSION_CONFLICT` | optimistic locking: the stored version is not the expected one; carries `expectedVersion`, `actualVersion` | `src/infrastructure/repositories/in-memory-write-repository.ts`, `persistence/in-memory-event-store.ts` | 409 |

## Application (`@jsisques/ddd-kit/application`)

Ships only the abstract `ApplicationException`. The concrete subclasses below live in `infrastructure` and `transport`.

## Infrastructure (`@jsisques/ddd-kit/infrastructure`)

All extend `ApplicationException`. None is registered, since `transport` cannot import `infrastructure`, so each answers 500 with its detail hidden until the application registers it.

| Class | CODE | Cause | Raised in | HTTP |
|---|---|---|---|---|
| `HandlerNotFoundException` | `HANDLER_NOT_FOUND` | a command or query dispatched with no handler for its class | `src/infrastructure/buses/in-memory-command-bus.ts`, `in-memory-query-bus.ts` | 500 |
| `HandlerAlreadyRegisteredException` | `HANDLER_ALREADY_REGISTERED` | a second handler registered for the same command or query class | same two buses | 500 |
| `UnitOfWorkNotActiveException` | `UNIT_OF_WORK_NOT_ACTIVE` | `registerChange` called outside `IUnitOfWork.run`, or a nested `run` that ends with changes after the outer one has settled | `src/infrastructure/persistence/in-memory-unit-of-work.ts` | 500 |
| `CircuitOpenException` | `CIRCUIT_OPEN` | a call rejected because the breaker is open, or half-open with its probe in flight ([resilience](../features/resilience/README.md)) | `src/infrastructure/resilience/circuit-breaker.ts` | 500 |
| `TimeoutException` | `TIMEOUT` | the work did not settle within `timeoutMs` | `src/infrastructure/resilience/timeout.ts` | 500 |

## Transport (`@jsisques/ddd-kit/transport`)

Both extend `ApplicationException`.

| Class | CODE | Cause | Raised in | HTTP |
|---|---|---|---|---|
| `InvalidRequestException` | `INVALID_REQUEST` | a request is not valid; carries every `IRequestIssue` (`detail`, `pointer`, `parameter`) | `validation/validate-input.ts`, `querying/parse-criteria.ts`, `graphql/criteria-input.ts`, `graphql/pagination-input.ts` (under `src/transport/`) | 400 |
| `UnauthenticatedException` | `UNAUTHENTICATED` | no token, or a malformed, invalid or expired one; the reason stays in `cause` and is never sent | the application's `IAuthenticator`, or the code that reads the token | 401 |

## Codes without a class

| Code | HTTP | Cause | Defined in |
|---|---|---|---|
| `INTERNAL_ERROR` | 500 | the server caught something that is neither a `DomainException` nor an `ApplicationException`; detail hidden | `src/transport/errors/internal-error-code.constants.ts` |
| `UNKNOWN_ERROR` | the response status | the client got a body it cannot read as an error | `src/presentation/errors/unknown-error-code.constants.ts` |

A context's own unregistered code also answers 500 with its detail hidden and the code kept (`error-status-registry.ts:UNREGISTERED_STATUS`). `title` is `HTTP <status>` for a status missing from `problem-details.ts:STATUS_TITLES`.

## Presentation (`@jsisques/ddd-kit/presentation`)

`ProblemDetailsError` is the client-side error, not an exception with a `CODE`: it carries the server's `code`, plus `fieldErrors` and `formErrors` for forms. `toProblemDetailsError` builds it from a REST body and `toProblemDetailsErrorFromGraphQL` from a GraphQL one (`src/presentation/errors/`).

## Contract tests

`tests/contracts/problem-details.spec.ts` and `tests/contracts/graphql-error.spec.ts` round-trip errors through JSON between `transport` and `presentation`. They do not assert every `KIT_STATUSES` entry.

## Open questions

- Which codes besides `VERSION_CONFLICT` and `TIMEOUT` are retryable, and should a client retry `VERSION_CONFLICT` automatically? `TBD (owner: Javier Plaza Sisqués)`
- Should `CIRCUIT_OPEN` and `TIMEOUT` get a status other than 500 by default, such as 503 and 504? Today their messages are hidden from the client. `TBD (owner: Javier Plaza Sisqués)`
- Should the `HANDLER_*` and `UNIT_OF_WORK_NOT_ACTIVE` codes stay unregistered? `TBD (owner: Javier Plaza Sisqués)`
