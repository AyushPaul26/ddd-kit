import type { ISnapshot, ISnapshotStore } from '../../domain/events/snapshot-store.js';

/**
 * In-memory snapshot store for tests and prototypes, in the same spirit as the in-memory event
 * store: one process, nothing survives a restart. One snapshot per stream — `save` replaces the
 * previous one, so `load` always returns the latest.
 */
export class InMemorySnapshotStore implements ISnapshotStore {
  private readonly snapshots = new Map<string, ISnapshot>();

  load(stream: string): ISnapshot | null {
    return this.snapshots.get(stream) ?? null;
  }

  save(snapshot: ISnapshot): void {
    this.snapshots.set(snapshot.stream, snapshot);
  }
}