import type { IInbox } from '../../application/messages/inbox.js';

/**
 * In-memory `IInbox` for tests and prototypes, in the same spirit as the other in-memory adapters:
 * one process, nothing survives a restart. Ids live in a set, so marking is idempotent by
 * construction — a redelivered event that arrives after its first delivery was marked is
 * recognized as already processed and the duplicate-dropping middleware drops it.
 *
 * The set never prunes: it grows with every distinct `eventId` it sees. That is fine for tests and
 * prototypes; a production adapter must persist the processed ids or bound their growth (for
 * example with a time-windowed or capped store), or memory grows without limit.
 */
export class InMemoryInbox implements IInbox {
  private readonly processedEventIds = new Set<string>();

  /** True once {@link markProcessed} recorded the id; false for an id nobody marked. */
  async isProcessed(eventId: string): Promise<boolean> {
    return this.processedEventIds.has(eventId);
  }

  /** Records the id as processed. Idempotent: marking the same id twice changes nothing. */
  async markProcessed(eventId: string): Promise<void> {
    this.processedEventIds.add(eventId);
  }
}