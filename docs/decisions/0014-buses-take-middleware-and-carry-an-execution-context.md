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

## Mechanism (decided in issue #24)

The context travels through a portable store port, neither passed by hand nor confined to Node:

- `IExecutionContext` (`correlationId`, `causationId`, `userId`, `tenantId`) travels with the handled message as an `IHandledMessage` (its `context` plus its `messageId`). Commands and queries carry a fresh UUID v7 `id` for causation.
- `dispatch(command, context?)` and `ask(query, context?)` take an optional context; the bus establishes it around the whole middleware chain and the handler, so events and middlewares read it through `currentHandledMessage()` / `currentExecutionContext()`. When omitted, the bus derives it: the ambient message's correlation, user and tenant with `causationId` = that message's id, or a fresh context when nothing is being handled.
- `IExecutionContextStore` is the port. The default store is portable: it keeps the runs in progress and reports the latest one's message, each run removing its own entry when it settles, so nesting is safe and nothing stays current once every run has settled. While runs overlap outside Node, a run can read the message of one that started after it. `AsyncLocalStorageExecutionContextStore` (infrastructure, `node:async_hooks`) isolates concurrent runs and is the one a Node composition root configures.
- While a message is being handled, `InMemoryWriteRepository.save` stamps the recorded events before publishing: `correlationId` from the context, `causationId` the handled message's id.
