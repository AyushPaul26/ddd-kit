import type { IntegrationEvent } from '../../application/events/integration-event.js';
import type { EventNameRegistry } from '../../application/messages/event-name-registry.js';
import type { IMessageSerializer } from '../../application/messages/message-serializer.js';

/** The wire shape `serialize` produces: the event as JSON, with `occurredAt` as an ISO string, as JSON does with `Date`. */
interface IJsonWireEvent {
  eventId: string;
  name: string;
  version: number;
  occurredAt: string;
  payload: unknown;
}

/**
 * Default `IMessageSerializer` of [ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md):
 * JSON on the wire. `deserialize` resolves `name` through the registry and fails loudly when the class
 * is not registered (a message whose class is unknown cannot be reconstructed with type) or when the
 * wire data is malformed (a parse failure is never swallowed).
 */
export class JsonMessageSerializer implements IMessageSerializer {
  constructor(private readonly registry: EventNameRegistry) {}

  serialize(event: IntegrationEvent): string {
    return JSON.stringify(event);
  }

  deserialize(name: string, payload: string): IntegrationEvent {
    if (this.registry.resolve(name) === undefined) {
      throw new Error(`JsonMessageSerializer: no event class registered for name "${name}"`);
    }
    const parsed = JSON.parse(payload) as IJsonWireEvent;
    return {
      eventId: parsed.eventId,
      name: parsed.name,
      version: parsed.version,
      occurredAt: new Date(parsed.occurredAt),
      payload: parsed.payload,
    };
  }
}