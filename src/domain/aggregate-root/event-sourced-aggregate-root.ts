import { AggregateRoot } from './aggregate-root.js';
import type { DomainEvent } from '../events/domain-event.js';
import type { ValueObject } from '../value-objects/value-object.js';

/**
 * Base for event-sourced aggregates ([ADR-0015](../../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)).
 * Extends `AggregateRoot` and owns the two operations that rebuild or advance the aggregate from
 * its events: `apply` changes the state and records the event together, and `rehydrate` replays a
 * stored history to rebuild the state and the version without recording anything. Subclasses only
 * implement `handleChange`, the business rule for one event; recording and versioning belong to
 * this base and are never repeated below it.
 */
export abstract class EventSourcedAggregateRoot<TId extends ValueObject<unknown, unknown>> extends AggregateRoot<TId> {
  /** The business rule that changes the state for one event. */
  protected abstract handleChange(event: DomainEvent): void;

  /**
   * Changes the state and records the event together: `handleChange` runs first, so if it throws
   * nothing is recorded and the version is untouched.
   */
  apply(event: DomainEvent): void {
    this.handleChange(event);
    this.record(event);
    this.setVersion(this.version + 1);
  }

  /**
   * Replays a stored history to rebuild the state: `handleChange` runs for each event in order,
   * nothing is recorded, and the version becomes the last event's `metadata.aggregateVersion`
   * (an empty history leaves the version at 0).
   */
  rehydrate(events: readonly DomainEvent[]): void {
    for (const event of events) {
      this.handleChange(event);
    }
    const last = events.at(-1);
    if (last !== undefined) {
      this.setVersion(last.aggregateVersion);
    }
  }

  /**
   * Restores the version from a snapshot, the step between restoring the state and replaying the
   * events after it: `rehydrate` overwrites the version when later events exist, and with none the
   * aggregate keeps the snapshot's version. The event-sourced repository uses it when it loads from
   * the latest snapshot ([ADR-0015](../../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)).
   */
  restoreVersion(version: number): void {
    this.setVersion(version);
  }
}