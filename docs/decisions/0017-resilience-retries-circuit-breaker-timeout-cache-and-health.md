# ADR-0017: Resilience ships a circuit breaker, a timeout, a cache and health indicators

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Circuit breaker | A state machine (closed, open, half-open) with a failure threshold, a window and a cool-down. It wraps any external call and combines with the `RetryPolicy` of [ADR-0016](0016-integration-events-travel-through-an-outbox-and-an-inbox.md) |
| Timeout | Cuts a slow call through an `AbortSignal`, so the breaker counts it as a failure |
| Cache | An `ICache` port with a time to live and an in-memory implementation |
| Health | An `IHealthIndicator` port and an aggregator that combines the indicators into one result |
| Not chosen | Bulkhead (concurrency limit), typed configuration |

## Context

`sisques-labs/nestjs-kit` had none of these. The owner chose them (2026-12-14). They are framework-free logic, which [ADR-0010](0010-the-kit-defines-how-to-work.md) keeps in the kit.

## Consequences

- The health response for HTTP is in [ADR-0020](0020-transport-and-presentation-edges.md).
- Redis or any real cache is an adapter of the application.
- A call admitted before the circuit breaker last opened does not count when it settles, even if the breaker has closed again, so calls from before an outage cannot re-open a recovered breaker ([#139](https://github.com/JSisques/ddd-kit/issues/139)).
