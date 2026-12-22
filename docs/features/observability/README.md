---
title: Observability — overview
owner: Javier Plaza Sisqués
sources:
  - src/application/observability/**
  - src/infrastructure/observability/**
  - src/infrastructure/buses/in-memory-event-bus.ts
verified: 6408c30
status: current
---

# Observability

Two [ports](../../glossary.md), one for logs and one for metrics, and a bus middleware that reports every message
through them. An application connects its own logger or metrics backend and the kit depends on neither
([ADR-0018](../../decisions/0018-observability-goes-through-logger-and-metrics-ports.md)).

Main use cases:

- Log and measure every command, query and event publication by registering one middleware.
- Plug in a logger or metrics library by implementing `ILogger` or `IMetrics`.
- Assert in a test what was measured, with `InMemoryMetrics`.

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph app["application (ports)"]
        ilog["ILogger"]
        imet["IMetrics"]
        imw["IBusMiddleware"]
    end
    subgraph infra["infrastructure (adapters)"]
        mw["ObservabilityBusMiddleware"]
        clog["ConsoleLogger"]
        mem["InMemoryMetrics"]
    end
    bus["Command, query and event buses"]

    bus --> mw
    mw -. implements .-> imw
    mw --> ilog
    mw --> imet
    clog -. implements .-> ilog
    mem -. implements .-> imet
```

| Component | Responsibility | Code |
|---|---|---|
| `ILogger` | Port: `log(level, message, fields?)` with levels `info`, `warn` and `error`. The contract says it never throws | `src/application/observability/logger.ts:ILogger` |
| `IMetrics` | Port: `increment` a counter, `observe` a value, both with string tags | `src/application/observability/metrics.ts:IMetrics` |
| `ObservabilityBusMiddleware` | Records one log entry, one count and one duration per bus operation | `src/infrastructure/observability/observability-bus-middleware.ts:ObservabilityBusMiddleware` |
| `ConsoleLogger` | Writes `level message {fields as JSON}` to `console.log`, `console.warn` or `console.error` | `src/infrastructure/observability/console-logger.ts:ConsoleLogger` |
| `InMemoryMetrics` | Keeps counters and observations in memory, read back with `counters()` and `observations()` | `src/infrastructure/observability/in-memory-metrics.ts:InMemoryMetrics` |

## What the middleware records

Register it on each bus with `bus.use(...)`. It takes an `ILogger`, an `IMetrics` and an `IClock`.

| Record | Name | Content |
|---|---|---|
| Counter | `bus.message` | Tags `message`, `outcome` |
| Observation | `bus.message.duration` | Milliseconds; tags `message`, `outcome` |
| Log entry | `<message> <outcome>` | Level `info` on success and `error` on failure; fields `message`, `correlationId`, `outcome`, `durationMilliseconds` |

- `message` is the class's `EVENT_NAME` if it declares one, and the class name otherwise. A `publish` is one record
  for the whole batch, named with the event names joined by commas.
- `outcome` is `success` or `error`. The error is rethrown unchanged, and neither the log entry nor the tags include it.
- `correlationId` comes from the [execution context](../messaging/README.md). It is `null` when an event is
  published outside any handled message. It is not a metric tag.

The middleware does not catch failures of the logger or the metrics adapter. One that throws replaces the
handler's result or error.

## Depends on / used by

- Uses: `IBusMiddleware`, the execution context and `IClock`.
- Used by: applications, on the [messaging](../messaging/README.md) buses. No other code in the kit uses these ports.

## See also

[Flows](flows.md) · [Resilience](../resilience/README.md) · [Glossary](../../glossary.md) · ADRs:
[0018](../../decisions/0018-observability-goes-through-logger-and-metrics-ports.md)

No `data.md` or `states.md`: nothing here is persisted or has a lifecycle.

## Open questions

- A batch of events produces a `message` tag made of all their names, which can create many distinct metric series.
  Is that acceptable for the backends applications will connect? `TBD (owner: Javier Plaza Sisqués)`
