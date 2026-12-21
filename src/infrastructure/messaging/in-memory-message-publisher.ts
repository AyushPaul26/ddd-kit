import type { IntegrationEvent } from '../../application/events/integration-event.js';
import type { IMessagePublisher } from '../../application/messages/message-publisher.js';

/**
 * In-memory `IMessagePublisher`: records every published event instead of sending it anywhere, so
 * tests and later the outbox relay (#35) can observe what the application published.
 */
export class InMemoryMessagePublisher implements IMessagePublisher {
  private readonly records: IntegrationEvent[] = [];

  async publish(event: IntegrationEvent): Promise<void> {
    this.records.push(event);
  }

  /** Snapshot of the recorded events, in publish order; later records do not change earlier snapshots. */
  get published(): readonly IntegrationEvent[] {
    return [...this.records];
  }
}