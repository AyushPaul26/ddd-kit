---
title: Messaging — overview
owner: Javier Plaza Sisqués
sources:
  - src/application/commands/**
  - src/application/events/**
  - src/application/queries/**
  - src/application/exceptions/**
  - src/infrastructure/buses/**
verified: 4794b3d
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
| `Command<TResult>` | Abstract base for an intent to change state; `TResult` is only a type, `resultType` is never set | `src/application/commands/command.ts:Command` |
| `CommandResult<TCommand>` | Type of what a command's handler returns (`void` when the command declares none) | `src/application/commands/command.ts:CommandResult` |
| `ICommandHandler` | Runs one command type; exactly one handler per command type; fails by throwing | `src/application/commands/command-handler.ts:ICommandHandler` |
| `ICommandBus` | `dispatch(command)` hands the command to its handler and returns its result | `src/application/commands/command-bus.ts:ICommandBus` |
| `Query<TResult>` | Abstract base for a question that changes no state | `src/application/queries/query.ts:Query` |
| `IQueryHandler` | Answers one query type; exactly one handler per query type; fails by throwing | `src/application/queries/query-handler.ts:IQueryHandler` |
| `IQueryBus` | `ask(query)` hands the query to its handler and returns its answer | `src/application/queries/query-bus.ts:IQueryBus` |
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
  an `IBusMiddleware` port `(message, next) => result` and a context carrying `correlationId`, `causationId`, user
  and tenant. No `IBusMiddleware` exists in `src/`; the roadmap lists them as milestones 5 and 6 (`ROADMAP.md`).
- **Cross-process delivery, retries, ordering guarantees**: the in-memory buses run in one process; those belong
  to the adapters an application writes ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)).

## See also

[Flows](flows.md) · [Glossary](../../glossary.md) · ADRs:
[0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) (buses are ports),
[0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md) (typed exceptions),
[0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) (middleware, planned)

No `data.md` for this feature: messages carry no persisted data of their own. A command or query is a plain
class whose fields belong to the bounded context; a domain event's only kit-defined fields are the envelope in
`IEventMetadata` (`src/domain/events/domain-event.ts`), documented with the domain feature. There is also no
`states.md`: commands, queries and events have a single shape, no lifecycle.

## Open questions

- Should `HANDLER_NOT_FOUND` and `HANDLER_ALREADY_REGISTERED` get a registered HTTP status instead of the
  default 500? `TBD (owner: Javier Plaza Sisqués)`
- Should an event handler that throws stop the delivery, as `InMemoryEventBus` does today, or be isolated by
  the planned middleware of ADR-0014? `TBD (owner: Javier Plaza Sisqués)`