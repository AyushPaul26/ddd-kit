import { describe, expect, it } from 'vitest';

import type { ISnapshot } from '../../domain/events/snapshot-store.js';
import { InMemorySnapshotStore } from './in-memory-snapshot-store.js';

const STREAM = 'orders-1';

function snapshot(version: number, value: number): ISnapshot {
  return { stream: STREAM, version, state: { value }, takenAt: new Date('2026-12-21T00:00:00Z') };
}

describe('InMemorySnapshotStore', () => {
  it('loads an unknown stream as null', async () => {
    const store = new InMemorySnapshotStore();

    expect(await store.load('unknown')).toBeNull();
  });

  it('saves a snapshot and loads it back for the same stream', async () => {
    const store = new InMemorySnapshotStore();
    const saved = snapshot(3, 3);

    await store.save(saved);

    expect(await store.load(STREAM)).toEqual(saved);
  });

  it('replaces the previous snapshot of the stream, so load returns the latest', async () => {
    const store = new InMemorySnapshotStore();
    await store.save(snapshot(2, 2));

    await store.save(snapshot(5, 5));

    expect((await store.load(STREAM))?.version).toBe(5);
  });
});