import type { DomainEvent } from '../../domain/events/domain-event.js';

/**
 * Port that delivers domain events to every handler of their type, in order.
 * The write repository calls it after it stores an aggregate, with the events the aggregate recorded.
 */
export interface IEventBus {
  publish(events: readonly DomainEvent[]): Promise<void>;
}
