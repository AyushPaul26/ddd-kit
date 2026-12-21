import { describe, expect, it } from 'vitest';

import { EveryNEventsSnapshotPolicy } from './every-n-events-snapshot-policy.js';

describe('EveryNEventsSnapshotPolicy', () => {
  it('does not snapshot below the threshold', () => {
    const policy = new EveryNEventsSnapshotPolicy(3);

    expect(policy.shouldSnapshot(0)).toBe(false);
    expect(policy.shouldSnapshot(2)).toBe(false);
  });

  it('snapshots at and above the threshold', () => {
    const policy = new EveryNEventsSnapshotPolicy(3);

    expect(policy.shouldSnapshot(3)).toBe(true);
    expect(policy.shouldSnapshot(5)).toBe(true);
  });

  it('throws for an n below 1 or not an integer', () => {
    expect(() => new EveryNEventsSnapshotPolicy(0)).toThrow(
      'EveryNEventsSnapshotPolicy requires n to be an integer >= 1',
    );
    expect(() => new EveryNEventsSnapshotPolicy(-2)).toThrow(
      'EveryNEventsSnapshotPolicy requires n to be an integer >= 1',
    );
    expect(() => new EveryNEventsSnapshotPolicy(1.5)).toThrow(
      'EveryNEventsSnapshotPolicy requires n to be an integer >= 1',
    );
  });
});