import { Entity } from '../entity/entity.js';
import type { DomainEvent } from '../events/domain-event.js';
import type { ValueObject } from '../value-objects/value-object.js';

/**
 * Base for every aggregate. Extends `Entity` (identity, null-safe equality by id) and keeps
 * its own event buffer and the version used as its concurrency token. A new aggregate starts
 * at version 0; a reconstituted one receives the stored version. How and when it is stored is
 * the write repository's concern, which calls `clearDomainEvents()` only once the events are
 * safely stored.
 */
export abstract class AggregateRoot<TId extends ValueObject<unknown, unknown>> extends Entity<TId> {
  private events: DomainEvent[] = [];

  constructor(id: TId, readonly version = 0) {
    super(id);
  }

  /**
   * Sets the version. Additive surface for the event-sourced hierarchy, which advances the version
   * when it records an event and rebuilds it when it rehydrates a history; the public behavior of
   * `version`, `record`, `peekDomainEvents` and `clearDomainEvents` is unchanged.
   */
  protected setVersion(version: number): void {
    // `version` is a readonly constructor property; this protected member is the one sanctioned
    // place where the event-sourced hierarchy advances it (apply) or rebuilds it (rehydrate).
    (this as { version: number }).version = version;
  }

  protected record(event: DomainEvent): void {
    this.events.push(event);
  }

  /** Reads the buffer without draining it. */
  peekDomainEvents(): readonly DomainEvent[] {
    return [...this.events];
  }

  /**
   * Empties the buffer, or removes only its `count` oldest events. A repository that stores the events
   * asynchronously passes how many it stored, so an event recorded in the meantime stays.
   */
  clearDomainEvents(count = this.events.length): void {
    this.events = this.events.slice(count);
  }
}
