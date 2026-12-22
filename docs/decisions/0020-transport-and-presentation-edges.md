# ADR-0020: Transport and presentation carry auth, correlation, idempotency and health

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| Layer | What | Decision |
|-------|------|----------|
| `transport` | Auth | An `IAuthenticator` port turns a token into a principal, and an `IAuthorizer` port checks a permission per tenant. They fill the user and tenant of the execution context. The concrete JWT stays in the application |
| `transport` | Context from headers | Reads `x-correlation-id` and `traceparent` to build the execution context, and returns the correlation id in the response |
| `transport` | Idempotency key | Reads the `Idempotency-Key` header and uses the inbox ([ADR-0016](0016-integration-events-travel-through-an-outbox-and-an-inbox.md)), so a repeated request does not repeat the command |
| `transport` | Health response | Turns the health aggregator's result ([ADR-0017](0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)) into a liveness and a readiness response |
| `presentation` | Client headers | A helper that adds `x-correlation-id` and `Idempotency-Key` to the front end's requests |
| `presentation` | GraphQL errors | Maps the errors of a GraphQL response to `ProblemDetailsError`, so the front end treats them as REST errors |

## Context

`sisques-labs/nestjs-kit` did auth and multi-tenancy with NestJS guards and decorators. The owner first left auth out, then added it (2026-12-14), so the kit defines the ports and the application plugs its token format. Everything here stays framework-free: functions that take a request or its headers and return data.

## Consequences

- An `IAuthenticator` reports a rejected token with the kit's `UnauthenticatedException`, registered as 401. Any other rejection is an operational failure and answers 500 unless its code is registered. The caller that reads the token throws the same exception when the request has none, or runs the request as anonymous if the operation allows it ([#132](https://github.com/JSisques/ddd-kit/issues/132)).
- An `IAuthorizer` check with a null `tenantId` checks only the permissions the user holds outside any tenant; it never means "any tenant", so a permission held only inside some tenant resolves false, and a caller that loses the tenant is denied it ([#133](https://github.com/JSisques/ddd-kit/issues/133)).
- The application's framework still sends the responses ([ADR-0005](0005-errors-are-rfc-9457-problem-details.md)).
- GraphQL on the server side is in [ADR-0021](0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md).
