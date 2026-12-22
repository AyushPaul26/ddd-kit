---
title: Messaging — overview
owner: Javier Plaza Sisqués
sources:
  - src/application/commands/**
  - src/application/events/**
  - src/application/execution-context/**
  - src/application/queries/**
  - src/application/exceptions/**
  - src/infrastructure/buses/**
  - src/infrastructure/execution-context/**
verified: 011a96c
status: current
---

# Messaging

The kit's CQRS-style messaging: three kinds of message ([Command](../../glossary.md),
[Query](../../glossary.md), [Domain event](../../glossary.md)), one handler contract each, and
three [ports](../../glossary.md) (the buses) that route a message to its handler. The buses are application
ports ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)); `infrastructure`
ships one in-memory adapter per bus, with no framework.

Main use cases:

- A use case sends a **command** to change state and gets what its handler returns.
- A read side sends a **query** and gets its answer, without changing state.
- A [write repository](../querying/README.md) publishes the **domain events** an aggregate recorded, to any number of handlers.

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph app["application (ports)"]
        cbus["ICommandBus.dispatch"]
        qbus["IQueryBus.ask"]
        ebus["IEventBus.publish"]
        ch["ICommandHandler.execute"]
        qh["IQueryHandler.execute"]
        eh["IEventHandler.handle"]
        aexc["ApplicationException"]
    end
    subgraph infra["infrastructure (adapters)"]
        imcb["InMemoryCommandBus"]
        imqb["InMemoryQueryBus"]
        imeb["InMemoryEventBus"]
        mt["MessageType (routing key)"]
        hnfe["HandlerNotFoundException"]
        hare["HandlerAlreadyRegisteredException"]
    end
    caller["Application code / handler"]
    wrepo["InMemoryWriteRepository"]

    imcb -. implements .-> cbus
    imqb -. implements .-> qbus
    imeb -. implements .-> ebus
    hnfe -. extends .-> aexc
    hare -. extends .-> aexc
    imcb -->|routes by MessageType| ch
    imqb -->|routes by MessageType| qh
    imeb -->|routes by MessageType| eh
    caller --> imcb
    caller --> imqb
    wrepo --> ebus
    wrepo -->|eventBus| imeb
```

| Component | Responsibility | Code |
|---|---|---|
| `Command<TResult>` | Abstract base for an intent to change state; carries a fresh UUID v7 `id` used for causation; `TResult` is only a type, `resultType` is never set | `src/application/commands/command.ts:Command` |
| `CommandResult<TCommand>` | Type of what a command's handler returns (`void` when the command declares none) | `src/application/commands/command.ts:CommandResult` |
| `ICommandHandler` | Runs one command type; exactly one handler per command type; fails by throwing | `src/application/commands/command-handler.ts:ICommandHandler` |
| `ICommandBus` | `dispatch(command, context?)` hands the command to its handler and returns its result | `src/application/commands/command-bus.ts:ICommandBus` |
| `Query<TResult>` | Abstract base for a question that changes no state; carries a fresh UUID v7 `id` used for causation | `src/application/queries/query.ts:Query` |
| `IQueryHandler` | Answers one query type; exactly one handler per query type; fails by throwing | `src/application/queries/query-handler.ts:IQueryHandler` |
| `IQueryBus` | `ask(query, context?)` hands the query to its handler and returns its answer | `src/application/queries/query-bus.ts:IQueryBus` |
| `IBusMiddleware` | `(message, next) => result`: a cross-cutting concern that wraps every bus operation; for `publish` the message is the whole batch | `src/application/middleware/bus-middleware.ts:IBusMiddleware` |
| `IExecutionContext` | The context of the message being handled: `correlationId`, `causationId`, `userId`, `tenantId`; the user and tenant are nullable ids the ADR-0020 auth ports fill: `IAuthenticator` resolves the principal and `toAuthContext` takes both ids from it, and both can stay null | `src/application/execution-context/execution-context.ts:IExecutionContext` |
| `IHandledMessage` | The message being handled as it travels: its `context` plus its `messageId` (null outside a bus dispatch) | `src/application/execution-context/execution-context.ts:IHandledMessage` |
| `IExecutionContextStore` | The port that carries the handled message around handler execution (`run`, `current`), with `configureExecutionContextStore`, `runWithMessage`, `currentHandledMessage` and `currentExecutionContext` | `src/application/execution-context/execution-context-store.ts:IExecutionContextStore` |
| `AsyncLocalStorageExecutionContextStore` | The Node store (`node:async_hooks`): isolates concurrent runs; the one a Node composition root configures | `src/infrastructure/execution-context/async-local-storage-execution-context-store.ts` |
| `IEventHandler` | Reacts to one [Domain event](../../glossary.md) type; any number of handlers, or none | `src/application/events/event-handler.ts:IEventHandler` |
| `IEventBus` | `publish(events)` delivers each event to every handler of its type, in order | `src/application/events/event-bus.ts:IEventBus` |
| `ApplicationException` | Base of every application failure, including the bus failures below; `code` typed as a literal from `static readonly CODE` | `src/application/exceptions/application.exception.ts:ApplicationException` |
| `InMemoryCommandBus` | `register(type, handler)` / `dispatch(command)`; routes by the exact class of the command | `src/infrastructure/buses/in-memory-command-bus.ts:InMemoryCommandBus` |
| `InMemoryQueryBus` | `register(type, handler)` / `ask(query)`; routes by the exact class of the query | `src/infrastructure/buses/in-memory-query-bus.ts:InMemoryQueryBus` |
| `InMemoryEventBus` | `subscribe(type, handler)` / `publish(events)`; delivers one event at a time, handlers in subscription order | `src/infrastructure/buses/in-memory-event-bus.ts:InMemoryEventBus` |
| `MessageType<TMessage>` | The class of a command, query or event, used by the in-memory buses as the routing key | `src/infrastructure/buses/message-type.ts:MessageType` |
| `HandlerNotFoundException` | Code `HANDLER_NOT_FOUND`: no handler is registered for the message class | `src/infrastructure/buses/handler-not-found.exception.ts` |
| `HandlerAlreadyRegisteredException` | Code `HANDLER_ALREADY_REGISTERED`: a second handler for a command or query class | `src/infrastructure/buses/handler-already-registered.exception.ts` |

Routing is by exact class (`MessageType`), read as `message.constructor` at dispatch time. There is no
interface-based or name-based routing, and no fallback: a subclass with no handler is a
`HandlerNotFoundException`, even if its base class has one.

## Execution context

Every command and query carries a fresh UUID v7 `id`. `dispatch(command, context?)` and `ask(query, context?)`
take an optional [execution context](../../glossary.md) — `correlationId`, `causationId`, the user and the
tenant ([ADR-0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md)). The bus
establishes it around the whole middleware chain and the handler, so middlewares and handlers read it through
`currentHandledMessage()` / `currentExecutionContext()` without anyone passing it by hand. When the context is
omitted the bus derives it: the ambient handled message's correlation, user and tenant with `causationId` =
that message's id, or a fresh context when nothing is being handled.

While a message is being handled, `InMemoryWriteRepository.save` stamps the recorded events before
publishing: each takes the context's `correlationId` and the handled message's id as `causationId`.

The store behind it is a port (`IExecutionContextStore`). The default store is portable and nesting-safe, and
nothing stays current once every run has settled; while runs overlap, a run can read the message of one that
started after it. A Node composition root configures the isolating one:

```ts
import { configureExecutionContextStore, AsyncLocalStorageExecutionContextStore } from '@jsisques/ddd-kit/infrastructure';

configureExecutionContextStore(new AsyncLocalStorageExecutionContextStore());
```

## Error model

Handlers and buses return their value directly and fail by throwing
([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)). `transport` maps every exception to an
RFC 9457 [Problem Details](../../glossary.md) body; unregistered codes answer 500
(`src/transport/errors/error-status-registry.ts:KIT_STATUSES` registers the kit's codes, and neither
`HANDLER_NOT_FOUND` nor `HANDLER_ALREADY_REGISTERED` is among them, so both reach a client as 500).

> Inferred: a missing or duplicated handler is a wiring mistake caught at start-up in practice, so leaving it out
> of the 400-status list of `KIT_STATUSES` looks deliberate. The owner may want a dedicated status.

## Depends on / used by

- Uses: `DomainEvent` and the aggregate's event buffer (`src/domain/events/domain-event.ts`,
  `src/domain/aggregate-root/aggregate-root.ts:peekDomainEvents`).
- Used by: every application that writes a use case; `InMemoryWriteRepository` publishes the recorded events
  through `IEventBus` (`src/infrastructure/repositories/in-memory-write-repository.ts:save`).

## Not built yet

- **Bus middleware and execution context** ([ADR-0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md)):
  shipped — `IBusMiddleware` on the three buses (issue #23), the execution context above (issue #24) and the
  context from incoming headers (issue #44): `executionContextFromHeaders` (`src/transport/context/execution-context-headers.ts`)
  reads `x-correlation-id` and the W3C `traceparent` into the context and returns the correlation id to set on
  the response, and the client headers (issue #49): `withClientHeaders` (`src/presentation/headers/client-headers.ts`)
  adds `x-correlation-id` and `Idempotency-Key` to front end requests, and the auth ports of ADR-0020
  (issue #43): `IAuthenticator` turns a token into a principal, `IAuthorizer` checks a permission per
  tenant, and `toAuthContext` fills the user and tenant of the context; both can stay null.
- **Cross-process delivery, ordering guarantees**: the in-memory buses run in one process; those belong
  to the adapters an application writes ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)).
  Retries and reliable delivery are no longer on that list: [ADR-0016](../../decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)
  ships `RetryPolicy` (`src/infrastructure/messaging/retry-policy.ts`), the dead letter queue
  (`src/application/messages/dead-letter-queue.ts`), the outbox with its relay
  (`src/application/messages/outbox.ts`, `src/infrastructure/messaging/outbox-relay.ts`), which publish
  integration events at least once with retry and dead letter, and the inbox with its duplicate-dropping
  event-bus middleware (`src/application/messages/inbox.ts`,
  `src/infrastructure/messaging/in-memory-inbox.ts`,
  `src/infrastructure/messaging/duplicate-drop-middleware.ts`), which removes the duplicates that
  at-least-once delivery brings (issue #36).

## See also

[Flows](flows.md) · [Glossary](../../glossary.md) · ADRs:
[0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) (buses are ports),
[0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md) (typed exceptions),
[0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) (middleware and execution context)

No `data.md` for this feature: messages carry no persisted data of their own. A command or query is a plain
class whose fields belong to the bounded context; a domain event's only kit-defined fields are the envelope in
`IEventMetadata` (`src/domain/events/domain-event.ts`), documented with the domain feature. There is also no
`states.md`: commands, queries and events have a single shape, no lifecycle.

## Open questions

- Should `HANDLER_NOT_FOUND` and `HANDLER_ALREADY_REGISTERED` get a registered HTTP status instead of the
  default 500? `TBD (owner: Javier Plaza Sisqués)`
- Should an event handler that throws stop the delivery, as `InMemoryEventBus` does today, or be isolated by
  the planned middleware of ADR-0014? `TBD (owner: Javier Plaza Sisqués)`