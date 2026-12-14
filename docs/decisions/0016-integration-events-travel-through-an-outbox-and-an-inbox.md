# ADR-0016: Integration events travel through an outbox and an inbox

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Integration events | `IntegrationEvent` is a public, versioned contract apart from `DomainEvent`. A translator port turns a domain event into zero or more integration events. Only integration events leave the bounded context |
| Serializer | An `IMessageSerializer` port with a JSON default, and a registry from `EVENT_NAME` to class to deserialize |
| Broker | `IMessagePublisher` and `IMessageConsumer` ports with in-memory implementations |
| Retry | A `RetryPolicy`: exponential backoff with jitter and a maximum of attempts, used by the relay, the consumer and any external call |
| Dead letter | An `IDeadLetterQueue` port receives the messages that run out of attempts |
| Outbox | An `IOutbox` port written inside the unit of work, and an `OutboxRelay` that reads pending entries, publishes them and marks them sent. Delivery is at least once |
| Inbox | An `IInbox` port remembers processed `eventId`s, and an event-bus middleware drops duplicates |

## Context

`sisques-labs/nestjs-kit` published events best-effort: its publisher and event store logged failures and never propagated them, and its consumer swallowed handler errors. Events could be lost silently. The outbox removes the loss; at-least-once delivery brings duplicates, which the inbox removes. The owner chose every piece (2026-12-14). [ADR-0004](0004-in-memory-repositories-and-criteria-evaluator.md) left the outbox for later; this is that later.

## Consequences

- No failure is swallowed: a message is published, retried, or sent to the dead letter queue.
- A domain model can change without breaking consumers, as long as the translator keeps the integration contract.
- Kafka, RabbitMQ, Avro or a schema registry are adapters of the application.
