---
title: Messaging — flows
owner: Javier Plaza Sisqués
sources:
  - src/application/commands/**
  - src/application/events/**
  - src/application/execution-context/**
  - src/application/messages/**
  - src/application/middleware/**
  - src/application/queries/**
  - src/infrastructure/buses/**
  - src/infrastructure/messaging/**
  - src/infrastructure/persistence/in-memory-unit-of-work.ts
  - src/infrastructure/repositories/in-memory-write-repository.ts
  - src/transport/idempotency/**
verified: 6408c30
status: current
---

# Flows

The flows below follow the in-memory adapters, the only ones the kit ships. A command and a query follow the
same shape; only the method name differs ([ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md)).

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
    B->>B: resolve the context, run the middlewares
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
retry, timeout or transaction of its own (a middleware can add them) and does not wrap the handler's error
([ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md)).

## Query ask

Identical to dispatch, with `ask(query)` and `IQueryHandler.execute`
(`src/infrastructure/buses/in-memory-query-bus.ts:ask`). A query with no handler rejects with
`HandlerNotFoundException` as well; the difference is only the method name and that the answer is a value the
caller reads, with no state change.

## Publishing domain events

The write repository is the usual publisher: `save` stores the aggregate, publishes `peekDomainEvents()`, and
then calls `clearDomainEvents()` (`src/infrastructure/repositories/in-memory-write-repository.ts:save`).
The diagram leaves out the middlewares, which wrap the whole batch.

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
                W-->>U: reject, the aggregate stays stored and keeps its events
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
  stored aggregate still holds its events. A second `save` of that same instance throws `VersionConflictException`,
  because the stored version has moved on and the instance's has not, so those events are not published again.
- An event nobody subscribes to is accepted and ignored (`publish` resolves `undefined`).
- Delivery order is: events in the given order, and within an event, handlers in subscription order, one at a
  time. There is no isolation between handlers and no dead-letter path.

> Inferred: stopping at the first failure is a deliberate starting point for tests and prototypes, where a
> failing handler must be visible.

## Outbox relay

The application translates a domain event and appends the result inside a
[unit of work](../aggregates-and-events/README.md). `InMemoryOutbox.append` throws
`UnitOfWorkNotActiveException` outside one, and a work that throws discards the entry. It does not undo an
aggregate already saved: `InMemoryWriteRepository` stores at once, without registering with the unit of work.

```mermaid
sequenceDiagram
    autonumber
    participant A as Application
    participant R as OutboxRelay
    participant O as IOutbox
    participant P as IMessagePublisher
    participant D as IDeadLetterQueue
    A->>R: relay()
    R->>O: readPending()
    loop each entry, in append order
        loop until success or attempts run out (RetryPolicy)
            R->>P: publish(event)
        end
        alt published
            R->>O: markSent(id)
        else failed, queue configured
            R->>D: record(event, lastError, attempts)
            R->>O: discard(id)
        else failed, no queue
            R-->>A: reject the last error, entry stays pending
        end
    end
    R-->>A: resolve
```

- The default policy makes 3 attempts, with backoff from 100 ms up to 10 s and jitter that removes up to half
  of each delay (`outbox-relay.ts`, `retry-policy.ts`).
- Without a dead letter queue, a failing entry stops the run, so the entries behind it wait. It is tried first
  again on the next `relay()`.
- If `record` or `discard` rejects, `relay()` rejects and the entry stays pending.
- If `markSent` fails after a publication, the event is published again next time. Two overlapping `relay()`
  calls can also publish the same entry twice.

## Inbox: dropping duplicate events

`DuplicateDropEventBusMiddleware` wraps the handling of one integration event. The application calls its
`handle(event, next)`; no kit bus or consumer runs it.

```mermaid
sequenceDiagram
    autonumber
    participant C as Application consumer
    participant M as DuplicateDropEventBusMiddleware
    participant I as IInbox
    participant H as Handler
    C->>M: handle(event, next)
    M->>I: isProcessed(eventId)
    alt already processed
        M-->>C: resolve undefined, handler skipped
    else new
        M->>H: next()
        alt handler fails
            H-->>C: same error, id left unmarked
        else handler succeeds
            M->>I: markProcessed(eventId)
            M-->>C: result
        end
    end
```

If `markProcessed` fails, the error propagates and a redelivery runs the handler again. Two concurrent
deliveries can both pass `isProcessed`, so handlers should be idempotent or the adapter must claim the id
atomically.

## Idempotent dispatch

`dispatchIdempotently(headers, inbox, dispatch)` applies the same rule to a client request
(`src/transport/idempotency/idempotent-dispatch.ts`).

```mermaid
sequenceDiagram
    autonumber
    participant S as Server code
    participant F as dispatchIdempotently
    participant I as IInbox
    participant D as dispatch callback
    S->>F: headers, inbox, dispatch
    opt request has a key
        F->>I: isProcessed(key)
    end
    alt key already processed
        F-->>S: dispatched false, no result
    else new key or no key
        F->>D: dispatch()
        alt dispatch fails
            D-->>S: same error, key left unmarked
        else dispatch succeeds
            F->>I: markProcessed(key), only with a key
            F-->>S: dispatched true, result
        end
    end
```

The header name is matched in any casing, and an empty value counts as no key. The first result is not stored,
so a repeated request cannot get it back. Concurrent requests with one key can both run. If `markProcessed`
fails, the request rejects although the command ran, and a retry runs it again.

## Failure summary

| Failure | Raised by | Where it surfaces | Code |
|---|---|---|---|
| No handler for the command class | `InMemoryCommandBus.dispatch` | rejected promise | `HANDLER_NOT_FOUND` |
| No handler for the query class | `InMemoryQueryBus.ask` | rejected promise | `HANDLER_NOT_FOUND` |
| Second handler for a command or query class | `register` | thrown synchronously at wiring time | `HANDLER_ALREADY_REGISTERED` |
| Handler throws | the handler | rejected `dispatch` / `ask` / `publish`, unwrapped | the handler's own code |
| Save at a stale version | `InMemoryWriteRepository.save` | rejected `save`, nothing published | `VERSION_CONFLICT` |
| `next()` called twice | the middleware chain | the operation fails | plain `Error` |
| Publication keeps failing | `OutboxRelay.relay` | dead letter queue, or rejected `relay` without one | the publisher's error |
| Append outside a unit of work | `InMemoryOutbox.append` | rejected promise | `UnitOfWorkNotActiveException` |
| Consumer handler throws | `InMemoryMessageConsumer.deliver` | rejected `deliver`, no retry | the handler's error |

## See also

[Overview](README.md) · [Glossary](../../glossary.md) ·
[ADR-0002](../../decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) ·
[ADR-0003](../../decisions/0003-handlers-fail-with-typed-exceptions.md) ·
[ADR-0014](../../decisions/0014-buses-take-middleware-and-carry-an-execution-context.md) ·
[ADR-0016](../../decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md) ·
[ADR-0020](../../decisions/0020-transport-and-presentation-edges.md)

## Open questions

- What retries or redelivery should a real bus or consumer give a handler that throws, and is "stop the batch"
  the behaviour an application inherits? `TBD (owner: Javier Plaza Sisqués)`
