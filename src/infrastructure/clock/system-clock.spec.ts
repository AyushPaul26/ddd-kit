import { describe, expect, it } from 'vitest';

import { SystemClock } from './system-clock.js';

describe('SystemClock', () => {
  it('returns the current time, between two readings taken around the call', () => {
    const clock = new SystemClock();
    const before = Date.now();
    const now = clock.now();
    const after = Date.now();

    expect(now).toBeInstanceOf(Date);
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(after);
  });
});