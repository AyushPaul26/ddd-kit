---
title: Error catalog
owner: Javier Plaza Sisqués
sources:
  - src/**/*exception*.ts
  - src/transport/errors/error-status-registry.ts
  - src/transport/errors/problem-details.ts
  - src/presentation/errors/problem-details-error.ts
verified: 4794b3d
status: current
---

# Error catalog

Every exception class the kit ships, its `CODE`, the HTTP status of the default `ErrorStatusRegistry` (`src/transport/errors/error-status-registry.ts:KIT_STATUSES`), and where it is raised. The rules of the status are in [ADR-0006](../decisions/0006-http-status-comes-from-a-per-context-registry.md); how the code reaches the client is in [Errors - flows](../features/errors/flows.md).

- **Retryable** means only what a source comment says: the caller of `IWriteRepository` "reloads and retries, or gives up" (`version-conflict.exception.ts`). Nothing else in the kit marks a retry, and the kit ships no retry policy for exceptions.
The sections below are grouped by the subpath export that ships each class. `Handler*Exception`, `InvalidRequestException` and `UnauthenticatedException` extend `ApplicationException` although their files live in `infrastructure` and `transport`.

## Domain (`@jsisques/ddd-kit/domain`)

| Class | CODE | Base | Cause | Raised in | HTTP (default) | Retryable |
|---|---|---|---|---|---|---|
| `DomainException<TCode>` | — (abstract) | `Error` | base for every domain failure | — | — | — |
| `FieldIsRequiredException` | `FIELD_IS_REQUIRED` | `DomainException` | a builder got `null` or `undefined` for a required field | `src/domain/builders/builder.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidEmailException` | `INVALID_EMAIL` | `DomainException` | empty, malformed, more than 254 characters, or a local part over 64 characters | `src/domain/value-objects/email/email.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidFilenameException` | `INVALID_FILENAME` | `DomainException` | empty, more than 255 characters, `.` or `..`, or path separators / control characters | `src/domain/value-objects/filename/filename.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidIpException` | `INVALID_IP` | `DomainException` | empty, or neither IPv4 (octets <= 255, no leading zeros) nor IPv6 | `src/domain/value-objects/ip/ip.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidLocaleException` | `INVALID_LOCALE` | `DomainException` | length outside 2-10, not a two-letter language with an optional region, or unknown to the runtime's `Intl` | `src/domain/value-objects/locale/locale.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidMimeTypeException` | `INVALID_MIME_TYPE` | `DomainException` | empty, more than 255 characters, or not of the form `type/subtype` | `src/domain/value-objects/mime-type/mime-type.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidPhoneException` | `INVALID_PHONE` | `DomainException` | after normalization, not E.164-style (`^\+[1-9]\d{1,14}$`) or fewer than 7 digits | `src/domain/value-objects/phone/phone.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidPhoneCodeException` | `INVALID_PHONE_CODE` | `DomainException` | after normalization, length outside 2-5, not `^\+[1-9]\d{0,3}$`, or not in the fixed allowlist | `src/domain/value-objects/phone-code/phone-code.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidSlugException` | `INVALID_SLUG` | `DomainException` | empty or only hyphens, more than 100 characters, invalid characters, or a leading/trailing hyphen | `src/domain/value-objects/slug/slug.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidStringException` | `INVALID_STRING` | `DomainException` | value not a string, wrong length, or pattern mismatch | `src/domain/value-objects/string/string.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidTimezoneException` | `INVALID_TIMEZONE` | `DomainException` | length outside 2-50, or not an IANA zone known to the runtime's `Intl` (case-sensitive) | `src/domain/value-objects/timezone/timezone.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidUrlException` | `INVALID_URL` | `DomainException` | empty, or does not start with `http` | `src/domain/value-objects/url/url.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidNumberException` | `INVALID_NUMBER` | `DomainException` | not finite, not an integer, out of `[min, max]`; bad bounds | `src/domain/value-objects/number/number.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidBooleanException` | `INVALID_BOOLEAN` | `DomainException` | value not a boolean | `src/domain/value-objects/boolean/boolean.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidDateException` | `INVALID_DATE` | `DomainException` | invalid Date, before `min`, after `max`; bad bounds | `src/domain/value-objects/date/date.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidEnumException` | `INVALID_ENUM` | `DomainException` | empty or duplicated values, value not in the list | `src/domain/value-objects/enum/enum.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidUuidException` | `INVALID_UUID` | `DomainException` | not a well-formed UUID, or wrong version | `src/domain/value-objects/uuid/uuid.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidColorException` | `INVALID_COLOR` | `DomainException` | empty, or neither hex (`#fff`, `#ffffff`), `rgb(r,g,b)`, `hsl(h,s%,l%)`, nor one of the fixed named colors | `src/domain/value-objects/color/color.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidHexException` | `INVALID_HEX` | `DomainException` | empty, or not a hexadecimal string | `src/domain/value-objects/hex/hex.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidJsonException` | `INVALID_JSON` | `DomainException` | not a JSON object (array, primitive, or malformed string), empty when `allowEmpty: false`, or a depth/required-keys/allowed-keys/schema violation | `src/domain/value-objects/json/json.value-object.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `InvalidFilterFieldException` | `INVALID_FILTER_FIELD` | `DomainException` | `FilterFieldRegistry` does not know the field, or the operator is not allowed on it | `src/domain/querying/filter-field-registry/filter-field-registry.ts` | 400 | TBD (owner: Javier Plaza Sisqués) |
| `VersionConflictException` | `VERSION_CONFLICT` | `DomainException` | optimistic locking: the stored version is not the one the aggregate was loaded at; carries `expectedVersion`, `actualVersion` | `src/infrastructure/repositories/in-memory-write-repository.ts` | 409 | yes (reloads and retries, per its comment) |

## Application (`@jsisques/ddd-kit/application`)

| Class | CODE | Base | Cause | Raised in | HTTP (default) | Retryable |
|---|---|---|---|---|---|---|
| `ApplicationException<TCode>` | — (abstract) | `Error` | base for every application failure | — | — | — |

No concrete `ApplicationException` subclass ships in `application`; the kit's own come from `infrastructure` and `transport`.

## Infrastructure (`@jsisques/ddd-kit/infrastructure`)

| Class | CODE | Base | Cause | Raised in | HTTP (default) | Retryable |
|---|---|---|---|---|---|---|
| `HandlerNotFoundException` | `HANDLER_NOT_FOUND` | `ApplicationException` | a command or query dispatched with no handler for its class (a wiring mistake) | `src/infrastructure/buses/in-memory-command-bus.ts`, `in-memory-query-bus.ts` | 500 (unregistered) | no: a wiring mistake must be fixed |
| `HandlerAlreadyRegisteredException` | `HANDLER_ALREADY_REGISTERED` | `ApplicationException` | a second handler registered for the same command or query class | `src/infrastructure/buses/in-memory-command-bus.ts`, `in-memory-query-bus.ts` | 500 (unregistered) | TBD (owner: Javier Plaza Sisqués); no code says |

## Transport (`@jsisques/ddd-kit/transport`)

| Class | CODE | Base | Cause | Raised in | HTTP (default) | Retryable |
|---|---|---|---|---|---|---|
| `InvalidRequestException` | `INVALID_REQUEST` | `ApplicationException` | a Standard Schema validation found issues; carries every `IRequestIssue` (`detail`, `pointer`, `parameter`) | `src/transport/validation/validate-input.ts:validateInput` | 400 | no: the request must change |
| `UnauthenticatedException` | `UNAUTHENTICATED` | `ApplicationException` | the request has no token, or it is malformed, invalid or expired; the reason stays in `cause` and is never sent | the application's `IAuthenticator`, or the code that reads the token when there is none | 401 | no: the request needs a valid token |

Synthetic codes (no class):

| Code | HTTP | Cause | Code |
|---|---|---|---|
| `INTERNAL_ERROR` | 500 | anything thrown that is not a `DomainException` or `ApplicationException`; detail hidden | `src/transport/errors/problem-details.ts:INTERNAL_ERROR_CODE` |
| any registered code | its status | an exception whose code is not in `KIT_STATUSES` and was not registered by the context; detail hidden, code kept | `error-status-registry.ts:UNREGISTERED_STATUS` |
| any status not in the title table | its status | `title` is `HTTP <status>` | `problem-details.ts:STATUS_TITLES` |

## Presentation (`@jsisques/ddd-kit/presentation`)

Not raised by the kit's backend; these are the client-side codes.

| Class / code | Cause | Raised in |
|---|---|---|
| `ProblemDetailsError` | an RFC 9457 body with a string `code`; `message` is the `detail`; `fieldErrors` and `formErrors` for forms | `src/presentation/errors/problem-details-error.ts:toProblemDetailsError` |
| `UNKNOWN_ERROR` | a body that is not an object or has no string `code`; status is the response status | `problem-details-error.ts:UNKNOWN_ERROR_CODE` |

## Default statuses of the kit

`KIT_STATUSES` registers 400 for `INVALID_BOOLEAN`, `INVALID_COLOR`, `INVALID_DATE`, `INVALID_EMAIL`, `INVALID_ENUM`, `INVALID_FILENAME`, `INVALID_HEX`, `INVALID_IP`, `INVALID_JSON`, `INVALID_LOCALE`, `INVALID_MIME_TYPE`, `INVALID_NUMBER`, `INVALID_PHONE`, `INVALID_PHONE_CODE`, `INVALID_SLUG`, `INVALID_STRING`, `INVALID_TIMEZONE`, `INVALID_URL`, `INVALID_UUID`, `INVALID_FILTER_FIELD`, `FIELD_IS_REQUIRED`, `INVALID_REQUEST` (22 codes), 401 for `UNAUTHENTICATED`, and 409 for `VERSION_CONFLICT` (`error-status-registry.ts`). A context may override any of them (`new ErrorStatusRegistry({ [InvalidUuidException.CODE]: 404 })`, `src/transport/errors/problem-details.spec.ts`).

> Inferred: the two `Handler*` codes are left unregistered because they are wiring mistakes that should never reach a client; registering them as 500 explicitly would only make the intent explicit.

## Contract test

`tests/contracts/problem-details.spec.ts` keeps both sides in step: it throws an `InvalidUuidException` and an `InvalidRequestException`, writes them with `toProblemDetails` (default registry), round-trips the body through `JSON.parse(JSON.stringify(...))`, and reads it back with `toProblemDetailsError`, asserting status, `code`, `detail`, `instance`, `fieldErrors` and `formErrors`. It does not assert every `KIT_STATUSES` entry; the per-code statuses are covered by `src/transport/errors/problem-details.spec.ts`.

## Open questions

- Is `VERSION_CONFLICT` the only retryable code, and should the client retry it automatically? `TBD (owner: Javier Plaza Sisqués)`
- Should the `Handler*` codes be registered explicitly (for example as 500) by the kit? `TBD (owner: Javier Plaza Sisqués)`