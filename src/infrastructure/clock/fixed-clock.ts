import type { IClock } from '../../application/clock/clock.js';

/**
 * Clock frozen at one instant, for tests. It reports the same instant on every call, as a fresh
 * Date, so callers cannot change the clock by mutating a value they receive.
 */
export class FixedClock implements IClock {
  private readonly instant: number;

  constructor(instant: Date) {
    this.instant = instant.getTime();
  }

  now(): Date {
    return new Date(this.instant);
  }
}