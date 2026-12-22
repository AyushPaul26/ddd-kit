---
title: Observability — flows
owner: Javier Plaza Sisqués
sources:
  - src/infrastructure/observability/observability-bus-middleware.ts
verified: 6408c30
status: current
---

# Observability: flows

## Recording one bus operation

```mermaid
sequenceDiagram
    participant B as Bus
    participant M as ObservabilityBusMiddleware
    participant N as next (middlewares and handler)
    participant P as IMetrics, ILogger

    B->>M: handle(message, next)
    M->>M: read name, correlationId, start time
    M->>N: next()
    alt succeeds
        N-->>M: result
        M->>P: count, duration, info entry
        M-->>B: result
    else throws
        N-->>M: error
        M->>P: count, duration, error entry
        M-->>B: same error
    end
```

The duration covers what runs inside `next()`, so middlewares registered before this one are not measured.

Back to the [overview](README.md).
