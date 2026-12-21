import { describe, expect, it } from 'vitest';

import type { IClock } from '../../application/clock/clock.js';
import type { ICache } from '../../application/cache/cache.js';
import { InMemoryCache } from './in-memory-cache.js';

class AdvanceableClock implements IClock {
  private current: number;

  constructor(start: Date) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceBy(milliseconds: number): void {
    this.current += milliseconds;
  }
}

const START = new Date('2026-01-01T00:00:00Z');

// Compile-time conformance: the in-memory adapter implements its port.
const conformanceCache: ICache = new InMemoryCache(new AdvanceableClock(START));

describe('InMemoryCache', () => {
  it('implements the ICache port', () => {
    expect(conformanceCache).toBeDefined();
  });

  describe('get', () => {
    it('returns undefined for a missing key', () => {
      const cache = new InMemoryCache(new AdvanceableClock(START));
      expect(cache.get('missing')).toBeUndefined();
    });

    it('returns the stored value by reference before the TTL elapses', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);
      const value = { sku: 'ABC', qty: 2 };

      cache.set('order:1', value, 1000);
      clock.advanceBy(999);

      expect(cache.get('order:1')).toBe(value);
    });

    it('returns undefined once the TTL has elapsed, and the entry is expired at exactly the TTL', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'value', 1000);

      clock.advanceBy(1000);
      expect(cache.get('order:1')).toBeUndefined();
    });

    it('replaces an expired entry on set, so the stale value never becomes visible', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'stale', 1000);
      clock.advanceBy(1000);
      cache.set('order:1', 'fresh', 1000);

      expect(cache.get('order:1')).toBe('fresh');
    });

    it('reads the expiry from the injected clock, not the system clock', () => {
      // A clock far in the past: with Date.now() the entry below would already be expired.
      const past = new AdvanceableClock(new Date('2000-01-01T00:00:00Z'));
      const cache = new InMemoryCache(past);

      cache.set('order:1', 'value', 60_000);
      expect(cache.get('order:1')).toBe('value');
    });
  });

  describe('set', () => {
    it('overwrites the stored value and restarts the TTL', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'first', 1000);
      clock.advanceBy(800);
      cache.set('order:1', 'second', 1000);
      clock.advanceBy(800);

      // 800 ms after the second set: the first TTL would have expired by now.
      expect(cache.get('order:1')).toBe('second');
    });

    it('stores nothing for a non-positive TTL and drops any previously stored value', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'value', 0);
      expect(cache.get('order:1')).toBeUndefined();

      cache.set('order:1', 'value', -5);
      expect(cache.get('order:1')).toBeUndefined();

      cache.set('order:1', 'value', 1000);
      cache.set('order:1', 'other', 0);
      expect(cache.get('order:1')).toBeUndefined();
    });
  });

  describe('delete', () => {
    it('removes the stored value so subsequent gets miss', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'value', 1000);
      cache.delete('order:1');

      expect(cache.get('order:1')).toBeUndefined();
    });

    it('is a no-op for an unknown key', () => {
      const clock = new AdvanceableClock(START);
      const cache = new InMemoryCache(clock);

      cache.set('order:1', 'value', 1000);
      cache.delete('does-not-exist');

      expect(cache.get('order:1')).toBe('value');
    });
  });
});