/**
 * Snapshot policy port
 * ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * decides when the repository takes a snapshot, from how many events the aggregate recorded since
 * its last snapshot. Taking one is an optimization, never a requirement: the event store keeps the
 * whole history either way.
 */
export interface ISnapshotPolicy {
  /** True when a snapshot should be taken after `eventsSinceLastSnapshot` new events. */
  shouldSnapshot(eventsSinceLastSnapshot: number): boolean;
}