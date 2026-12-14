/**
 * Port that supplies the current time. Domain code receives the present from a clock instead of
 * reading the system clock, so time-dependent behavior stays deterministic in tests (DDD-11).
 */
export interface IClock {
  now(): Date;
}