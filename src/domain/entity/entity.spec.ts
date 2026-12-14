import { describe, expect, it } from 'vitest';

import { Entity as EntityFromBarrel } from '../index.js';
import { UuidValueObject } from '../value-objects/uuid/uuid.value-object.js';
import { Entity } from './entity.js';

const ID_A = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const ID_B = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';

class SampleEntity extends Entity<UuidValueObject> {}

describe('Entity', () => {
  it('exposes its id', () => {
    const id = new UuidValueObject(ID_A);

    expect(new SampleEntity(id).id).toBe(id);
  });

  it('is equal to another entity of the same class and id', () => {
    const entity = new SampleEntity(new UuidValueObject(ID_A));

    expect(entity.equals(new SampleEntity(new UuidValueObject(ID_A)))).toBe(true);
  });

  it('is not equal to an entity with a different id', () => {
    const entity = new SampleEntity(new UuidValueObject(ID_A));

    expect(entity.equals(new SampleEntity(new UuidValueObject(ID_B)))).toBe(false);
  });

  it('is not equal to null or undefined', () => {
    const entity = new SampleEntity(new UuidValueObject(ID_A));

    expect(entity.equals(null)).toBe(false);
    expect(entity.equals(undefined)).toBe(false);
  });

  it('is not equal to an entity of another subclass with the same id value', () => {
    class OtherEntity extends Entity<UuidValueObject> {}

    const entity = new SampleEntity(new UuidValueObject(ID_A));

    expect(entity.equals(new OtherEntity(new UuidValueObject(ID_A)))).toBe(false);
  });

  it('is re-exported from the domain barrel', () => {
    expect(EntityFromBarrel).toBe(Entity);
  });
});