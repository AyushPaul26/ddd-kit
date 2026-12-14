import { describe, expect, it } from 'vitest';

import { FixedClock } from './fixed-clock.js';

describe('FixedClock', () => {
  it('returns the instant it was given, as a new Date on every call', () => {
    const instant = new Date('2026-01-01T00:00:00Z');
    const clock = new FixedClock(instant);

    const first = clock.now();
    const second = clock.now();

    expect(first).toBeInstanceOf(Date);
    expect(first).not.toBe(second);
    expect(first.getTime()).toBe(instant.getTime());
    expect(second.getTime()).toBe(instant.getTime());
  });

  it('is not changed when a caller mutates a value it got from now()', () => {
    const clock = new FixedClock(new Date('2026-01-01T00:00:00Z'));

    clock.now().setFullYear(2030);

    expect(clock.now().getTime()).toBe(new Date('2026-01-01T00:00:00Z').getTime());
  });

  it('is not changed when a caller mutates the instant it was given', () => {
    const instant = new Date('2026-01-01T00:00:00Z');
    const clock = new FixedClock(instant);

    instant.setFullYear(2030);

    expect(clock.now().getTime()).toBe(new Date('2026-01-01T00:00:00Z').getTime());
  });
});