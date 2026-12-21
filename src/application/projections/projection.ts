import type { IStoredEvent } from '../../domain/events/event-store.js';

/**
 * A read-model projection ([ADR-0019](../../../docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md)):
 * consumes events and updates a read model owned by the implementation. Its checkpoint is a
 * position of `IEventStore.readAll` ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * the highest position consumed so far, so a consumption that stops resumes from the last
 * checkpoint. Rebuilding clears the read model and reads from position 0.
 */
export interface IProjection {
  /**
   * The highest `readAll` position consumed so far; `0` when nothing was consumed or after a
   * rebuild. Consumption resumes from here: `readAll(projection.checkpoint)`.
   */
  readonly checkpoint: number;

  /**
   * Consumes `events` in the global order of `readAll` and updates the read model. After the call
   * the checkpoint is the highest position consumed, so the next consumption resumes after it.
   */
  project(events: readonly IStoredEvent[]): void;

  /**
   * Clears the read model and resets the checkpoint to `0`: the next consumption reads the whole
   * global stream from position 0.
   */
  rebuild(): void;
}