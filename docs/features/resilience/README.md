---
title: Resilience — overview
owner: Javier Plaza Sisqués
sources:
  - src/infrastructure/resilience/**
  - src/application/cache/**
  - src/infrastructure/cache/**
  - src/application/health/**
  - src/transport/health/**
verified: 6408c30
status: current
---

# Resilience

Building blocks for an application that depends on something that can be slow or down: a circuit breaker, a
timeout, a cache with a time to live and health checks
([ADR-0017](../../decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)). Retries belong
to [messaging](../messaging/README.md).

Main use cases:

- Stop calling a dependency that keeps failing, and probe it again after a cool-down.
- Cut a call that takes too long.
- Keep a value in memory for a limited time.
- Answer liveness and readiness requests from the state of the dependencies.

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph app["application"]
        icache["ICache"]
        ind["IHealthIndicator"]
        agg["HealthAggregator"]
        clock["IClock"]
    end
    subgraph infra["infrastructure"]
        cb["CircuitBreaker"]
        to["Timeout"]
        mem["InMemoryCache"]
    end
    subgraph transport["transport"]
        resp["toLivenessResponse / toReadinessResponse"]
    end
    dep["Dependency (database, queue, HTTP service)"]

    mem -. implements .-> icache
    mem --> clock
    cb --> clock
    cb -->|wraps work| to
    to -->|AbortSignal| dep
    agg -->|check| ind
    ind --> dep
    resp -->|reads the report of| agg
```

The arrow from `CircuitBreaker` to `Timeout` is a composition the caller writes. Neither class knows the other.

| Component | Responsibility | Code |
|---|---|---|
| `CircuitBreaker` | Rejects calls after repeated failures; see [states](states.md). It reads time only from `IClock` | `src/infrastructure/resilience/circuit-breaker.ts:CircuitBreaker` |
| `CircuitOpenException` | Code `CIRCUIT_OPEN`: the call was rejected and the work never ran | `src/infrastructure/resilience/circuit-breaker.ts:CircuitOpenException` |
| `Timeout` | Rejects a call that does not settle in time and aborts its signal; also takes an external `AbortSignal` | `src/infrastructure/resilience/timeout.ts:Timeout` |
| `TimeoutException` | Code `TIMEOUT`: the time ran out first | `src/infrastructure/resilience/timeout.ts:TimeoutException` |
| `ICache` | Port: `get`, `set` with a time to live in milliseconds, `delete`. All synchronous | `src/application/cache/cache.ts:ICache` |
| `InMemoryCache` | `ICache` in one process, for tests and prototypes | `src/infrastructure/cache/in-memory-cache.ts:InMemoryCache` |
| `IHealthIndicator` | Port: a named check of one dependency, `healthy` or `unhealthy` | `src/application/health/health.ts:IHealthIndicator` |
| `HealthAggregator` | Runs every indicator in parallel and builds one report | `src/application/health/health-aggregator.ts:HealthAggregator` |
| `toLivenessResponse`, `toReadinessResponse` | Turn a report into an HTTP status and a body ([ADR-0020](../../decisions/0020-transport-and-presentation-edges.md)) | `src/transport/health/health-response.ts` |

## Timeout

The kit cannot stop the underlying call. The work has to honor the signal it receives to release its resources.
A result that arrives after the time ran out is discarded. If the external signal aborts first, the call rejects
with that signal's reason.

## Cache

- Expiry is lazy. An expired entry is dropped when its key is read, and there is no sweep or size limit, so
  entries nobody reads again stay in memory.
- A time to live of zero or less stores nothing and removes the previous value.
- `get` returns `undefined` for a missing key, so a stored `undefined` looks the same as a miss.
- Values are kept by reference, with no serialization.

## Health

- The report is `unhealthy` if any indicator is. With no indicators it is `healthy`.
- An indicator whose `check()` fails is reported `unhealthy`, with the error message in `details.error`.
- Results are keyed by `name`. With two indicators of the same name only one result is listed, although both count
  towards the overall status.
- The aggregator puts no time limit on a check, so a check that never settles blocks the report. Wrap it in a
  `Timeout` inside the indicator.
- Both responses answer 200 when healthy and 503 when unhealthy. Liveness sends the status only. Readiness also
  sends every indicator result, including its `details`.

## Depends on / used by

- Uses: `IClock` (`src/application/clock/clock.ts`) and `ApplicationException`. The HTTP status of
  `CIRCUIT_OPEN` and `TIMEOUT` is documented in [errors](../errors/README.md).
- Used by: applications. No other code in the kit calls these classes. The application writes the indicators, sends
  the HTTP response and, for a real cache such as Redis, writes the adapter.

## See also

[States](states.md) · [Flows](flows.md) · [Messaging](../messaging/README.md) (`RetryPolicy`) ·
[Observability](../observability/README.md) · ADRs:
[0017](../../decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md),
[0020](../../decisions/0020-transport-and-presentation-edges.md)

No `data.md`: nothing here is persisted.

## Open questions

- Every rejection counts against the circuit breaker, including a domain or validation error thrown by the work.
  Should the caller be able to choose which errors count? `TBD (owner: Javier Plaza Sisqués)`
- Readiness returns indicator `details`, including raw error messages. Is that endpoint meant to be private?
  `TBD (owner: Javier Plaza Sisqués)`
- Liveness uses the same report as readiness, so a failing dependency also fails liveness unless the application
  builds it from a separate aggregator. Is that intended? `TBD (owner: Javier Plaza Sisqués)`
