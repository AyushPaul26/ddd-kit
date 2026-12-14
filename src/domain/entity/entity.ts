import type { ValueObject } from '../value-objects/value-object.js';

/**
 * Base for every entity. An entity is defined by its identity, not by its
 * attributes: two entities with the same id are the same entity, whatever their
 * other state. It holds the id and compares by identity (same class, equal id);
 * equality is null-safe so callers can compare without guarding.
 */
export abstract class Entity<TId extends ValueObject<unknown, unknown>> {
  constructor(readonly id: TId) {}

  /** Same class and equal id. Null-safe. */
  equals(other: Entity<TId> | null | undefined): boolean {
    if (other === null || other === undefined) return false;
    if (other.constructor !== this.constructor) return false;
    return this.id.equals(other.id);
  }
}