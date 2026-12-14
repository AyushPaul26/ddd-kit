import { ValueObject } from '../../domain/value-objects/value-object.js';

/**
 * Turns an id into a map key. Value objects are keyed by their primitives, so two equal ids give the
 * same key; the type is part of the key, so `1` and `'1'` stay apart.
 */
export function storageKey(id: unknown): string {
  const primitives: unknown = id instanceof ValueObject ? id.toPrimitives() : id;
  if (typeof primitives === 'object' && primitives !== null) {
    const entries = Object.entries(primitives).sort(([a], [b]) => (a < b ? -1 : Number(a > b)));
    return `object:${JSON.stringify(entries)}`;
  }
  return `${typeof primitives}:${String(primitives)}`;
}
