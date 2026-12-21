import type { DomainEvent } from '../../domain/events/domain-event.js';
import type { IntegrationEvent } from './integration-event.js';

/**
 * Port that turns one domain event into zero or more integration events
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)):
 * it is the seam that keeps the public integration contract stable while the domain model changes.
 * A domain event maps to zero or more integration events. Zero means the event stays inside the bounded context; nothing is published.
 */
export interface IDomainEventTranslator {
  /** Returns the integration events this domain event produces, in contract order; empty for none. */
  translate(event: DomainEvent): Promise<readonly IntegrationEvent[]>;
}