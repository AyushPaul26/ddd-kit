import type { IntegrationEvent } from '../events/integration-event.js';

/**
 * Converts an integration event to and from its wire format ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 * `deserialize` needs to know the event class behind a name, so an implementation resolves names
 * through an `EventNameRegistry`: a name with no registered class cannot be reconstructed with type.
 */
export interface IMessageSerializer {
  /** Wire format of the event. */
  serialize(event: IntegrationEvent): string;
  /** Reconstructs the event from the wire format; throws when `name` is not registered or the payload is malformed. */
  deserialize(name: string, payload: string): IntegrationEvent;
}