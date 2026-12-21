import type { ISnapshotPolicy } from '../../domain/events/snapshot-policy.js';

/**
 * Snapshot policy that takes a snapshot every `n` events
 * ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * `shouldSnapshot` is true once at least `n` events were recorded since the last snapshot. `n` must
 * be an integer >= 1: a threshold below 1 would snapshot on every save.
 */
export class EveryNEventsSnapshotPolicy implements ISnapshotPolicy {
  constructor(private readonly n: number) {
    if (!Number.isInteger(n) || n < 1) {
      throw new Error('EveryNEventsSnapshotPolicy requires n to be an integer >= 1');
    }
  }

  shouldSnapshot(eventsSinceLastSnapshot: number): boolean {
    return eventsSinceLastSnapshot >= this.n;
  }
}