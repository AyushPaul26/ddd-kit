import type { IntegrationEvent } from '../events/integration-event.js';

/**
 * Port that sends an integration event across bounded-context boundaries
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 * Application code publishes through this port; the infrastructure adapters decide how the event
 * leaves the process (today: recorded in memory; later: an outbox relay, issues #33-#36).
 */
export interface IMessagePublisher {
  /**
   * Sends `event` across the boundary. Resolves with nothing once the event has been sent;
   * rejects with the original failure when sending fails, never swallowing it, so the caller can
   * decide what to do with an event that did not leave.
   */
  publish(event: IntegrationEvent): Promise<void>;
}