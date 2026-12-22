---
title: Messaging — overview
owner: Javier Plaza Sisqués
sources:
  - src/application/commands/**
  - src/application/events/**
  - src/application/exceptions/**
  - src/application/execution-context/**
  - src/application/messages/**
  - src/application/middleware/**
  - src/application/queries/**
  - src/infrastructure/buses/**
  - src/infrastructure/execution-context/**
  - src/infrastructure/messaging/**
  - src/infrastructure/repositories/in-memory-write-repository.ts
  - src/infrastructure/serialization/**
  - src/presentation/headers/**
  - src/transport/auth/**
  - src/transport/context/**
  - src/transport/idempotency/**
verified: 6408c30
status: current
---

# Messaging

The kit's CQRS-style messaging. Inside one process, [Commands, Queries and Domain events](../../glossary.md)
travel through three buses ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)).
Across bounded contexts, only integration events travel, through an outbox and an inbox
([ADR-0016](../../decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)). The kit also
carries an execution context through both, and defines the auth, header and idempotency pieces at the edges
([ADR-0020](../../decisions/0020-transport-and-presentation-edges.md)). Nothing here needs a framework.

Main use cases:

- A use case sends a command to change state, or a query to read it.
- A [write repository](../querying/README.md) publishes the domain events an aggregate recorded.
- An application turns domain events into integration events and relays them at least once.
- A receiver drops repeated events, and a server drops repeated requests.

## Buses and middleware

```mermaid
flowchart TB
    caller["Application code"]
    repo["InMemoryWriteRepository"]
    cq["InMemoryCommandBus<br/>InMemoryQueryBus"]
    eb["InMemoryEventBus"]
    mw["IBusMiddleware chain"]
    ctx["IExecutionContextStore"]
    handler["Command or query handler"]
    events["Event handlers"]

    caller --> cq
    cq --> mw --> handler
    cq -->|establishes context| ctx
    repo -->|publish| eb
    eb --> mw
    mw --> events
```

| Component | Responsibility | Code |
|---|---|---|
| `Command`, `Query` | Base classes for an intent to change state and for a question; each instance gets a UUID v7 `id`, used for causation; the result type exists only for the type checker | `src/application/commands/command.ts`, `src/application/queries/query.ts` |
| `ICommandHandler`, `IQueryHandler` | One handler per command or query type; fails by throwing | `src/application/commands/command-handler.ts`, `src/application/queries/query-handler.ts` |
| `IEventHandler` | Reacts to one domain event type; any number of handlers, or none | `src/application/events/event-handler.ts` |
| `ICommandBus`, `IQueryBus`, `IEventBus` | Ports: `dispatch`, `ask`, `publish` | `src/application/commands/command-bus.ts`, `src/application/queries/query-bus.ts`, `src/application/events/event-bus.ts` |
| `InMemoryCommandBus`, `InMemoryQueryBus`, `InMemoryEventBus` | One-process adapters; route by the exact class (`MessageType`) | `src/infrastructure/buses/` |
| `IBusMiddleware` | Wraps every `dispatch`, `ask` or `publish`; added with `use`, first added is outermost; `next` runs at most once; for `publish` the message is the whole batch | `src/application/middleware/bus-middleware.ts`, `src/infrastructure/buses/middleware-chain.ts` |
| `ApplicationException` | Base of application failures, with a literal `code` | `src/application/exceptions/application.exception.ts` |
| `HandlerNotFoundException`, `HandlerAlreadyRegisteredException` | Wiring mistakes: `HANDLER_NOT_FOUND`, `HANDLER_ALREADY_REGISTERED` | `src/infrastructure/buses/` |

Routing reads `message.constructor`. There is no name-based routing and no fallback to a base class.
Handlers and buses return values directly and fail by throwing
([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)); how exceptions reach a client is in
[errors](../errors/README.md). The kit's own middlewares are described in
[aggregates and events](../aggregates-and-events/README.md) (unit of work) and
[observability](../observability/README.md).

## Execution context

`dispatch` and `ask` take an optional `IExecutionContext`: `correlationId`, `causationId`, `userId`,
`tenantId` ([ADR-0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md)). The bus
establishes it around the middleware chain and the handler. An explicit context is used as it is. Without
one, the bus copies the correlation, user and tenant of the message being handled and sets `causationId` to
that message's id, or starts a fresh context. `publish` does not establish a context of its own, so event
handlers see the one that was current when the events were published.

While a message is being handled, `InMemoryWriteRepository.save` stamps the recorded events with its
correlation and id before publishing them.

| Component | Responsibility | Code |
|---|---|---|
| `IExecutionContext`, `IHandledMessage` | The context, and the context plus the handled `messageId` | `src/application/execution-context/execution-context.ts` |
| `IExecutionContextStore` | Port that holds the handled message; read with `currentHandledMessage` and `currentExecutionContext` | `src/application/execution-context/execution-context-store.ts` |
| `AsyncLocalStorageExecutionContextStore` | Node store that isolates concurrent runs | `src/infrastructure/execution-context/` |

The default store is portable and handles nesting, but while runs overlap, one can read the message of a run
that started after it. A Node application should call
`configureExecutionContextStore(new AsyncLocalStorageExecutionContextStore())` at its composition root.

## Integration events, outbox and inbox

```mermaid
flowchart LR
    tr["IDomainEventTranslator"] -->|integration events| ob["IOutbox"]
    relay["OutboxRelay"] -->|reads| ob
    relay --> retry["RetryPolicy"]
    relay --> pub["IMessagePublisher"]
    relay -->|attempts exhausted| dlq["IDeadLetterQueue"]
    cons["IMessageConsumer"] --> handler["MessageHandler"]
    dedupe["DuplicateDropEventBusMiddleware"] --> inbox["IInbox"]
    ser["IMessageSerializer"] --> reg["EventNameRegistry"]
```

The diagram has gaps on purpose: the kit does not connect the translator to the outbox, the publisher to the
consumer, or the consumer to the duplicate-drop middleware. The application does that wiring, and calls
`relay()` itself. [Flows](flows.md) shows the behaviour and the failure paths.

| Component | Responsibility | Code |
|---|---|---|
| `IntegrationEvent`, `generateIntegrationEvent` | Versioned public contract, apart from `DomainEvent`; the factory validates name, version, date and id | `src/application/events/integration-event.ts` |
| `IDomainEventTranslator` | Port: one domain event to zero or more integration events; the application implements it | `src/application/events/domain-event-translator.ts` |
| `IMessageSerializer`, `JsonMessageSerializer` | Wire format; the JSON adapter rejects an unregistered name and unparseable JSON, does not check the other fields, and returns a plain object | `src/application/messages/message-serializer.ts`, `src/infrastructure/serialization/` |
| `EventNameRegistry` | Maps `EVENT_NAME` to a class and rejects a name reused by another class | `src/application/messages/event-name-registry.ts` |
| `IMessagePublisher`, `InMemoryMessagePublisher` | Sends an event out; the in-memory one only records it | `src/application/messages/message-publisher.ts`, `src/infrastructure/messaging/in-memory-message-publisher.ts` |
| `IMessageConsumer`, `InMemoryMessageConsumer` | One handler per event name; an unknown name is ignored, a handler error propagates, with no retry or dead letter | `src/application/messages/message-consumer.ts`, `src/infrastructure/messaging/in-memory-message-consumer.ts` |
| `RetryPolicy` | Exponential backoff with jitter and a maximum of attempts | `src/infrastructure/messaging/retry-policy.ts` |
| `IDeadLetterQueue`, `InMemoryDeadLetterQueue` | Keeps the event, last error and attempt count of a message that ran out of attempts | `src/application/messages/dead-letter-queue.ts`, `src/infrastructure/messaging/in-memory-dead-letter-queue.ts` |
| `IOutbox`, `InMemoryOutbox` | Pending integration events, appended inside a unit of work and visible only after it commits | `src/application/messages/outbox.ts`, `src/infrastructure/messaging/in-memory-outbox.ts` |
| `OutboxRelay` | Publishes pending entries in order, at least once | `src/infrastructure/messaging/outbox-relay.ts` |
| `IInbox`, `InMemoryInbox` | Remembers processed ids; the in-memory set never prunes | `src/application/messages/inbox.ts`, `src/infrastructure/messaging/in-memory-inbox.ts` |
| `DuplicateDropEventBusMiddleware` | Skips an already processed integration event; it takes one `IntegrationEvent`, so `InMemoryEventBus.use` does not accept it despite its name | `src/infrastructure/messaging/duplicate-drop-middleware.ts` |

## Edges: auth, headers and idempotency

| Component | Responsibility | Code |
|---|---|---|
| `executionContextFromHeaders` | Takes the correlation id from a valid `x-correlation-id`, else the `traceparent` trace id, else a new one; returns it also as `responseCorrelationId`; user, tenant and causation are null | `src/transport/context/execution-context-headers.ts` |
| `IAuthenticator`, `IPrincipal` | Port that turns a token into a user and tenant; a rejected token is `UnauthenticatedException` | `src/transport/auth/authenticator.ts`, `src/transport/auth/principal.ts`, `src/transport/auth/unauthenticated.exception.ts` |
| `toAuthContext` | Takes `userId` and `tenantId` from a principal; the application merges them into the context | `src/transport/auth/principal.ts` |
| `IAuthorizer` | Port that checks a permission per tenant; a null tenant never means any tenant | `src/transport/auth/authorizer.ts` |
| `dispatchIdempotently` | Skips a request whose `Idempotency-Key` the inbox already holds | `src/transport/idempotency/idempotent-dispatch.ts` |
| `withClientHeaders` | Front end helper that sets `x-correlation-id` and, when given, `Idempotency-Key` | `src/presentation/headers/client-headers.ts` |

The token format, the permission model and the reading of the token from the request belong to the
application.

## Depends on / used by

- Uses: `DomainEvent` and the aggregate's event buffer
  ([aggregates and events](../aggregates-and-events/README.md)), and the unit of work the in-memory outbox
  registers with.
- Used by: applications that write use cases; `InMemoryWriteRepository` publishes through `IEventBus`.

## Not built yet

- Broker adapters. The buses, publisher and consumer work in one process, and cross-process delivery and
  ordering belong to the adapters an application writes.
- Durable outbox, inbox and dead letter queue adapters. The in-memory ones lose everything on restart.
- Retry and dead letter on the consuming side, which ADR-0016 describes, and replay of dead letters.
- Implementations of `IDomainEventTranslator`, `IAuthenticator` and `IAuthorizer`.

## See also

[Flows](flows.md) · [Glossary](../../glossary.md) · ADRs:
[0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md),
[0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md),
[0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md),
[0016](../../decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md),
[0020](../../decisions/0020-transport-and-presentation-edges.md)

No `data.md`: the kit defines no persistent schema for these messages. No `states.md`: an outbox entry only
goes from pending to sent or discarded, which the relay flow covers.

## Open questions

- Should `HANDLER_NOT_FOUND` and `HANDLER_ALREADY_REGISTERED` get a registered HTTP status (see
  [errors](../errors/README.md))? `TBD (owner: Javier Plaza Sisqués)`
- Should an event handler that throws stop the delivery, as `InMemoryEventBus` does today? A middleware wraps
  the whole batch, so it cannot isolate one handler. `TBD (owner: Javier Plaza Sisqués)`
- Should idempotency keys be scoped by tenant, user or operation? Today the bare header value goes into the
  inbox. `TBD (owner: Javier Plaza Sisqués)`
