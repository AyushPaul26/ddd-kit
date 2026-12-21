import type { IntegrationEvent } from '../../application/events/integration-event.js';
import type { IOutbox, OutboxEntry } from '../../application/messages/outbox.js';
import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';
import type { InMemoryUnitOfWork } from '../persistence/in-memory-unit-of-work.js';

/** An entry as the adapter stores it: the public entry plus the pending/sent state. */
interface IOutboxRecord {
  readonly entry: OutboxEntry;
  sent: boolean;
}

/**
 * In-memory `IOutbox` for tests and prototypes, in the same spirit as the other in-memory adapters:
 * one process, nothing survives a restart. Each append registers its change with
 * {@link InMemoryUnitOfWork.registerChange}, so the entry commits atomically with the unit of work
 * and is discarded when the work throws — an entry from a rolled-back unit is never published.
 * Appending outside an active unit of work throws `UnitOfWorkNotActiveException`, exactly like the
 * unit of work's own change registration. The real outbox adapter ships with the event store.
 */
export class InMemoryOutbox implements IOutbox {
  private readonly records: IOutboxRecord[] = [];

  constructor(private readonly unitOfWork: InMemoryUnitOfWork) {}

  /**
   * Appends `event` as pending inside the running unit of work: the entry becomes visible only when
   * the work commits. Throws `UnitOfWorkNotActiveException` outside an active unit of work.
   */
  async append(event: IntegrationEvent): Promise<void> {
    const record: IOutboxRecord = {
      entry: { id: generateUuidV7(), event, appendedAt: new Date() },
      sent: false,
    };
    this.unitOfWork.registerChange(() => {
      this.records.push(record);
    });
  }

  /** Pending entries in append order; later appends, marks and discards do not change the result. */
  async readPending(): Promise<readonly OutboxEntry[]> {
    return this.records.filter((record) => !record.sent).map((record) => record.entry);
  }

  /** Marks the entry sent, so it leaves the pending list. No-op for an unknown id. */
  async markSent(id: string): Promise<void> {
    const record = this.records.find((candidate) => candidate.entry.id === id);
    if (record !== undefined) record.sent = true;
  }

  /** Removes the entry entirely, so the relay does not reprocess it. No-op for an unknown id. */
  async discard(id: string): Promise<void> {
    const index = this.records.findIndex((candidate) => candidate.entry.id === id);
    if (index !== -1) this.records.splice(index, 1);
  }
}