import type { IntegrationEvent } from '../events/integration-event.js';

/**
 * An integration event waiting to leave, as stored in an {@link IOutbox}
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 * Pending/sent state lives in the adapter, not here: the entry is the minimal public shape.
 */
// The entry is the public shape the issue and the design name `OutboxEntry`; renaming it to the
// interface-prefix convention would diverge the public API, waived here as for `IntegrationEvent`.
// eslint-disable-next-line @typescript-eslint/naming-convention
export interface OutboxEntry {
  /** Identifier the outbox gave the entry; the relay marks and discards by it. */
  readonly id: string;
  /** The integration event waiting to be published. */
  readonly event: IntegrationEvent;
  /** When the entry was appended inside its unit of work. */
  readonly appendedAt: Date;
}

/**
 * Port that stores integration events inside the unit of work and lets the relay publish them
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md),
 * issue #35): the append commits atomically with the unit of work, so an entry never exists for a
 * work that throws, and delivery is at least once — the relay publishes pending entries until they
 * are marked sent or end in the dead letter queue.
 */
export interface IOutbox {
  /**
   * Appends `event` as pending inside the unit of work being run: the entry becomes visible to
   * {@link readPending} only when the work commits, and is discarded when the work throws.
   * Throws `UnitOfWorkNotActiveException` when called outside an active unit of work.
   */
  append(event: IntegrationEvent): Promise<void>;

  /**
   * Pending entries — appended, not yet marked sent nor discarded — in append order. Later appends,
   * marks and discards do not change a snapshot already returned.
   */
  readPending(): Promise<readonly OutboxEntry[]>;

  /**
   * Marks the entry `id` sent, so {@link readPending} no longer returns it. No-op for an unknown id.
   */
  markSent(id: string): Promise<void>;

  /**
   * Removes the entry `id` entirely — an entry that ended in the dead letter queue, so the relay
   * does not reprocess it forever. No-op for an unknown id.
   */
  discard(id: string): Promise<void>;
}