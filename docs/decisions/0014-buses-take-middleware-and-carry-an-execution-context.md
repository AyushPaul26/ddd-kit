# ADR-0014: Buses take middleware and carry an execution context

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Middleware | An `IBusMiddleware` port, `(message, next) => result`, registered on the command, query and event buses. It wraps every `dispatch`, `ask` and `publish`, in registration order |
| Execution context | The context of the message being handled carries `correlationId`, `causationId`, the user and the tenant. Events recorded while handling it take those values, without passing them by hand |

## Context

`sisques-labs/nestjs-kit` measured its buses by patching `bus.execute`, because `@nestjs/cqrs` has no middleware. The kit owns its buses ([ADR-0002](0002-buses-are-application-ports-with-in-memory-adapters.md)), so every cross-cutting concern hooks in through middleware instead: the unit of work, the inbox, logging and metrics. The owner chose both pieces (2026-12-14).

## Consequences

- The in-memory buses run the middleware chain.
- How the context travels (an `AsyncLocalStorage`-like port or an explicit argument) is decided in its pull request; the kit must still run outside Node.
- The user and the tenant come from the auth ports of [ADR-0020](0020-transport-and-presentation-edges.md), or from the application.
