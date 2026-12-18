---
title: Messaging — flows
owner: Javier Plaza Sisqués
sources:
  - src/application/commands/**
  - src/application/events/**
  - src/application/queries/**
  - src/infrastructure/buses/**
  - src/infrastructure/repositories/in-memory-write-repository.ts
verified: 4794b3d
status: current
---

# Flows

Every flow below is the behaviour of the in-memory adapters of `src/infrastructure/buses/`, which is the only
implementation the kit ships. A command and a query follow the same shape; only the method name and the
handler cardinality differ ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)).

## Registering a handler

```mermaid
flowchart TB
    start["register(Type, handler)"] --> known{"handlers.has(Type)?"}
    known -->|yes| dup["throw HandlerAlreadyRegisteredException synchronously<br/>(type.name in the message)"]
    known -->|no| set["handlers.set(Type, handler)"]
    note["Command and query: one handler per class"] -.-> known
    ev["InMemoryEventBus.subscribe(Type, handler)"] -.->|"no check, appends"| list["handlers.push into the array for Type"]
```

- `InMemoryCommandBus.register` and `InMemoryQueryBus.register` throw
  `HandlerAlreadyRegisteredException` (`HANDLER_ALREADY_REGISTERED`) **synchronously**, not as a rejected
  promise, and keep the first handler (`src/infrastructure/buses/in-memory-command-bus.ts:register`).
- `InMemoryEventBus.subscribe` accepts any number of handlers per event type and appends to the list
  (`src/infrastructure/buses/in-memory-event-bus.ts:subscribe`).

## Command dispatch

```mermaid
sequenceDiagram
    autonumber
    participant C as Caller
    participant B as InMemoryCommandBus
    participant H as ICommandHandler
    C->>B: dispatch(new PlaceOrder('book'))
    B->>B: type = command.constructor
    alt no handler for that exact class
        B-->>C: reject HandlerNotFoundException<br/>code HANDLER_NOT_FOUND, "No handler registered for PlaceOrder"
    else handler registered
        B->>H: execute(command)
        alt handler succeeds
            H-->>B: result
            B-->>C: resolve result, typed as the command result
        else handler throws
            H-->>B: throw error
            B-->>C: reject the same error, unwrapped
        end
    end
```

Grounded in `src/infrastructure/buses/in-memory-command-bus.ts:dispatch` and
`src/infrastructure/buses/in-memory-buses.spec.ts` ("propagates what the handler throws"). The bus has no
retry, no timeout, no transaction and no wrapping of the handler's error
([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)).

## Query ask

Identical to dispatch, with `ask(query)` and `IQueryHandler.execute`
(`src/infrastructure/buses/in-memory-query-bus.ts:ask`). A query with no handler rejects with
`HandlerNotFoundException` as well; the difference is only the method name and that the answer is a value the
caller reads, with no state change.

## Publishing domain events

The write repository is the usual publisher: `save` stores the aggregate, publishes `peekDomainEvents()`, and
then calls `clearDomainEvents()` (`src/infrastructure/repositories/in-memory-write-repository.ts:save`).

```mermaid
sequenceDiagram
    autonumber
    participant U as Use case
    participant W as InMemoryWriteRepository
    participant B as InMemoryEventBus
    participant H1 as Handler 1
    participant H2 as Handler 2
    U->>W: save(aggregate)
    W->>W: version check, store snapshot at version + 1
    W->>B: publish(aggregate.peekDomainEvents())
    loop each event, in array order
        loop each handler of event.constructor, in subscription order
            B->>H1: handle(event)
            alt handler throws
                H1-->>B: throw error
                B-->>W: reject the same error
                W-->>U: reject; the aggregate stays stored and keeps its events
            else handler succeeds
                H1-->>B: ok
                B->>H2: handle(event)
                H2-->>B: ok
            end
        end
    end
    B-->>W: resolve
    W->>W: aggregate.clearDomainEvents()
    W-->>U: resolve
```

What the code does when an event handler throws
(`src/infrastructure/buses/in-memory-event-bus.ts:publish`, tested in
`src/infrastructure/buses/in-memory-buses.spec.ts`, "stops at the first handler that throws"):

- The remaining handlers **of that event** do not run: the loop `await`s each handler and lets the error escape.
- Every **later event of the batch** does not run either: one event stops the whole `publish`.
- The error reaches the caller as-is. With `InMemoryWriteRepository`, `clearDomainEvents()` never runs, so the
  stored aggregate still holds its events; a second `save` would publish them again. The repository documents
  exactly that: "If the bus throws, the aggregate stays stored and keeps its events".
- An event nobody subscribes to is accepted and ignored (`publish` resolves `undefined`).
- Delivery order is: events in the given order, and within an event, handlers in subscription order, one at a
  time. There is no isolation between handlers and no dead-letter path.

> Inferred: the all-or-nothing behaviour is a deliberate starting point for tests and prototypes, where a
> failing handler must be visible. Isolating handlers is a middleware concern (ADR-0014), which is not built.

## Failure summary

| Failure | Raised by | Where it surfaces | Code |
|---|---|---|---|
| No handler for the command class | `InMemoryCommandBus.dispatch` | rejected promise | `HANDLER_NOT_FOUND` |
| No handler for the query class | `InMemoryQueryBus.ask` | rejected promise | `HANDLER_NOT_FOUND` |
| Second handler for a command or query class | `register` | thrown synchronously at wiring time | `HANDLER_ALREADY_REGISTERED` |
| Handler throws | the handler | rejected `dispatch` / `ask` / `publish`, unwrapped | the handler's own code |
| Save at a stale version | `InMemoryWriteRepository.save` | rejected `save`, nothing published | `VERSION_CONFLICT` |

## See also

[Overview](README.md) · [Glossary](../../glossary.md) ·
[ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) ·
[ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md) ·
[ADR-0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) (planned middleware)

## Open questions

- What retries or redelivery should a real bus give a handler that throws, and is "stop the batch" the
  behaviour an application inherits? `TBD (owner: Javier Plaza Sisqués)`