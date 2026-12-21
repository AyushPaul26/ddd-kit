import type { DomainEvent } from '../../domain/events/domain-event.js';
import type { IEventStore, IStoredEvent } from '../../domain/events/event-store.js';
import { VersionConflictException } from '../../domain/repositories/version-conflict.exception.js';

/**
 * In-memory event store for tests and prototypes, in the same spirit as the in-memory unit of work
 * and repositories: one process, nothing survives a restart.
 *
 * Each stream keeps its events in append order and its stored version is the last event's
 * `aggregateVersion` (0 for a stream never written). `append` checks `expectedVersion` against it
 * before storing anything and throws `VersionConflictException` on a mismatch. Every appended batch
 * gets consecutive monotonic positions, so `readAll` returns the events of every stream in one
 * global order: by position, and within a batch in append order.
 */
export class InMemoryEventStore implements IEventStore {
  private readonly streams = new Map<string, DomainEvent[]>();
  private readonly global: IStoredEvent[] = [];
  private lastPosition = 0;

  append(stream: string, events: readonly DomainEvent[], expectedVersion: number): void {
    const stored = this.streams.get(stream) ?? [];
    const actualVersion = stored.at(-1)?.aggregateVersion ?? 0;
    if (expectedVersion !== actualVersion) {
      throw new VersionConflictException(stream, expectedVersion, actualVersion);
    }
    for (const event of events) {
      stored.push(event);
      this.lastPosition += 1;
      this.global.push({ event, position: this.lastPosition });
    }
    this.streams.set(stream, stored);
  }

  read(stream: string, fromVersion: number): DomainEvent[] {
    return (this.streams.get(stream) ?? []).filter((event) => event.aggregateVersion >= fromVersion);
  }

  readAll(fromPosition: number): IStoredEvent[] {
    return this.global.filter((stored) => stored.position >= fromPosition);
  }
}