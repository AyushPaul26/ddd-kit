/**
 * Port that stores values with a time to live ([ADR-0017](../../../docs/decisions/0017-resilience-retries-circuit-breaker-timeout-cache-and-health.md)).
 * Application code reads and writes through this port; the infrastructure adapters decide where the
 * values live (today: process memory; later: Redis or any real cache, which is an adapter of the
 * application). Values are opaque: the port applies no serialization policy, so adapters that need
 * bytes serialize them themselves.
 */
export interface ICache {
  /**
   * Returns the value stored under `key`, or `undefined` when the key is missing or its time to
   * live has elapsed. Implementations may drop expired entries when reading; an expired key always
   * reads as missing.
   */
  get<T>(key: string): T | undefined;

  /**
   * Stores `value` under `key` for `ttlMilliseconds`, replacing any previous value and restarting
   * the time to live. A non-positive `ttlMilliseconds` stores nothing and drops any value already
   * stored under `key`: the value never becomes visible.
   */
  set<T>(key: string, value: T, ttlMilliseconds: number): void;

  /**
   * Removes the value stored under `key`. No-op when the key is missing or already expired.
   */
  delete(key: string): void;
}