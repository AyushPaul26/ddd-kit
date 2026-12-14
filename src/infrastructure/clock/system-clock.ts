import type { IClock } from '../../application/clock/clock.js';

/**
 * Clock that reads the system time. The one place in the kit meant to read the clock; domain and
 * application code receive the present through the IClock port instead.
 */
export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }
}