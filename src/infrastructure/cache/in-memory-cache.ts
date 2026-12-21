import type { IClock } from '../../application/clock/clock.js';
import type { ICache } from '../../application/cache/cache.js';

/** An entry as the adapter stores it: the value plus the instant it expires. */
interface ICacheRecord {
  readonly value: unknown;
  readonly expiresAt: number;
}

/**
 * In-memory `ICache` for tests and prototypes, in the same spirit as the other in-memory adapters:
 * one process, nothing survives a restart. Expiry is lazy: entries are checked (and dropped) when
 * they are read or deleted, never by a background sweep, and the instant comes only from the
 * injected {@link IClock}, so time-dependent behavior stays deterministic in tests. A real cache
 * (Redis or any other) ships as another adapter of the application ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)).
 */
export class InMemoryCache implements ICache {
  private readonly entries: Map<string, ICacheRecord> = new Map();

  constructor(private readonly clock: IClock) {}

  /** Returns the stored value, or `undefined` when the key is missing or expired; expired entries are dropped here. */
  get<T>(key: string): T | undefined {
    const record = this.entries.get(key);
    if (record === undefined) return undefined;
    if (record.expiresAt <= this.clock.now().getTime()) {
      this.entries.delete(key);
      return undefined;
    }
    return record.value as T;
  }

  /**
   * Stores `value` under `key` for `ttlMilliseconds`, replacing any previous value. A non-positive
   * `ttlMilliseconds` stores nothing and drops any value already stored under `key`.
   */
  set<T>(key: string, value: T, ttlMilliseconds: number): void {
    if (ttlMilliseconds <= 0) {
      this.entries.delete(key);
      return;
    }
    this.entries.set(key, { value, expiresAt: this.clock.now().getTime() + ttlMilliseconds });
  }

  /** Removes the value stored under `key`. No-op when the key is missing. */
  delete(key: string): void {
    this.entries.delete(key);
  }
}