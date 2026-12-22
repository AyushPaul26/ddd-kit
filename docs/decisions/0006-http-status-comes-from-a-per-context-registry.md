# ADR-0006: The HTTP status of each exception comes from a per-context registry

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Where the status lives | In a registry in `transport` that maps an exception `code` to an HTTP status. Exceptions never know about HTTP |
| Who registers | Each bounded context registers the codes of its own exceptions |
| The kit's own codes | Registered by the kit: every `Invalid*Exception`, `FieldIsRequiredException` and `InvalidRequestException` map to 400; `UnauthenticatedException` to 401; `VersionConflictException` maps to 409. A context can override them |
| Unregistered codes | 500 |
| Detail from 500 on | Generic, so the message of an unexpected failure does not leak; the `code` stays |
| Anything else thrown | 500 with code `INTERNAL_ERROR` |

`VersionConflictException` lives in `domain`, next to `IWriteRepository`, because `transport` cannot import `infrastructure` (added in [#6](https://github.com/JSisques/ddd-kit/issues/6), 2026-12-14).

The name `ErrorStatusRegistry` is an assumption; the issue may rename it.

## Context

There is no central list of exception codes: each bounded context adds its own. Putting the status on the exception would bring HTTP into `domain` and break the dependency rule of the layers. Mapping by exception family (domain to 422, and so on) needs no setup but gives no control per case.

## Consequences

- `domain` and `application` stay free of HTTP.
- A context that forgets to register a code answers 500 for it, which shows up in its tests instead of hiding a wrong status.
