import { describe, expect, it } from 'vitest';

import type { IClock } from '../clock/clock.js';
import type { ICache } from './cache.js';

// A minimal in-spec double, so the port can be exercised without the infrastructure adapter.
class RecordingCache implements ICache {
  readonly stored = new Map<string, { value: unknown; expiresAt: number }>();
  readonly deleted: string[] = [];

  constructor(private readonly clock: IClock) {}

  get<T>(key: string): T | undefined {
    const entry = this.stored.get(key);
    if (entry === undefined) return undefined;
    if (entry.expiresAt <= this.clock.now().getTime()) {
      this.stored.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMilliseconds: number): void {
    if (ttlMilliseconds <= 0) {
      this.stored.delete(key);
      return;
    }
    this.stored.set(key, { value, expiresAt: this.clock.now().getTime() + ttlMilliseconds });
  }

  delete(key: string): void {
    this.deleted.push(key);
    this.stored.delete(key);
  }
}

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

// Compile-time conformance: any ICache can be consumed through the port type alone.
const clock = new AdvanceableClock(START);
const conformanceCache: ICache = new RecordingCache(clock);

describe('ICache port', () => {
  it('is consumable through the port type with a locally implemented cache', () => {
    expect(conformanceCache).toBeDefined();
  });

  it('documents the contract: get returns undefined for missing and expired keys, set stores with a TTL, delete removes', () => {
    const cache: ICache = new RecordingCache(clock);

    expect(cache.get('missing')).toBeUndefined();

    cache.set('key', { sku: 'ABC' }, 1000);
    expect(cache.get('key')).toEqual({ sku: 'ABC' });

    clock.advanceBy(1000);
    expect(cache.get('key')).toBeUndefined();

    cache.set('key', 'value', 1000);
    cache.delete('key');
    expect(cache.get('key')).toBeUndefined();
  });

  it('documents that a non-positive TTL never makes the value visible and drops any stored value', () => {
    const cache: ICache = new RecordingCache(clock);

    cache.set('key', 'value', 0);
    expect(cache.get('key')).toBeUndefined();

    cache.set('key', 'value', 1000);
    cache.set('key', 'other', -5);
    expect(cache.get('key')).toBeUndefined();
  });
});