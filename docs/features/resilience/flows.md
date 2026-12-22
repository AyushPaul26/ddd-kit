---
title: Resilience — flows
owner: Javier Plaza Sisqués
sources:
  - src/infrastructure/resilience/circuit-breaker.ts
  - src/infrastructure/resilience/timeout.ts
verified: 6408c30
status: current
---

# Resilience: flows

## A call behind a breaker and a timeout

The caller composes them as `breaker.execute(() => timeout.execute(work))`.

```mermaid
sequenceDiagram
    participant C as Caller
    participant B as CircuitBreaker
    participant T as Timeout
    participant W as work(signal)

    C->>B: execute
    alt open, or probe in flight
        B-->>C: CircuitOpenException
    else admitted
        B->>T: execute(work)
        T->>W: work(signal)
        alt settles in time
            W-->>T: result or error
            T-->>B: result or error
            B-->>C: result or error
        else time runs out
            T->>W: abort signal
            T-->>B: TimeoutException
            B->>B: count one failure
            B-->>C: TimeoutException
        end
    end
```

To add retries, put [`RetryPolicy`](../messaging/README.md) between the two:
`breaker.execute(() => retry.execute(() => timeout.execute(work)))`. Each attempt then has its own time limit, and
the breaker counts one failure only after the last attempt fails.

Back to the [overview](README.md).
