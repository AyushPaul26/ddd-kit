# ADR-0018: Observability goes through logger and metrics ports

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Ports | Minimal `ILogger` and `IMetrics` interfaces |
| Middleware | Bus middlewares log and measure each message: duration, outcome and `correlationId` |
| Implementations | A console logger and in-memory metrics |

## Context

`sisques-labs/nestjs-kit` depended on winston and Prometheus directly and measured its buses by patching them. The owner chose ports plus middleware (2026-12-14), so an application connects winston, pino, Prometheus or OpenTelemetry without the kit depending on them.

## Consequences

- The kit has no logging or metrics dependency.
- The middlewares use [ADR-0014](0014-buses-take-middleware-and-carry-an-execution-context.md).
