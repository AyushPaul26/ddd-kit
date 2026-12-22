/**
 * A snapshot of an event-sourced aggregate
 * ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * its serialized state at a known stream version, so the repository restores it instead of replaying
 * the whole stream and replays only the events after `version`. `state` is opaque to the domain: the
 * snapshot configuration of the repository owns how the state is serialized and restored.
 */
export interface ISnapshot {
  /** The stream the snapshot belongs to (the aggregate type and the storage key of its id). */
  stream: string;
  /** The aggregate version the state represents; replay resumes at `version + 1` (`read` is inclusive). */
  version: number;
  /** The aggregate's serialized state, opaque to the domain. */
  state: unknown;
  /** When the snapshot was taken. */
  takenAt: Date;
}

/**
 * Snapshot store port
 * ([ADR-0015](../../../docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)):
 * the storage of the latest snapshot of each event-sourced stream. One snapshot per stream — `save`
 * replaces the previous one, so `load` always returns the latest. The snapshots only skip replay:
 * the event store stays the source of truth and keeps every event. Every method is asynchronous, so an
 * adapter can be backed by a real database.
 */
export interface ISnapshotStore {
  /** Returns the latest snapshot of `stream`, or `null` when the stream has none. */
  load(stream: string): Promise<ISnapshot | null>;

  /** Stores `snapshot`, replacing any previous snapshot of the same stream. */
  save(snapshot: ISnapshot): Promise<void>;
}