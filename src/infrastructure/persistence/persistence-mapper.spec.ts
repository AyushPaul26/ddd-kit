import { describe, expect, expectTypeOf, it } from 'vitest';

import { AggregateRoot, UuidValueObject } from '../../domain/index.js';
import type { IPersistenceMapper } from './persistence-mapper.js';

const ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

interface IAccountModel {
  id: string;
  name: string;
  version: number;
}

class Account extends AggregateRoot<UuidValueObject> {
  constructor(id: UuidValueObject, readonly name: string, version = 0) {
    super(id, version);
  }
}

class AccountMapper implements IPersistenceMapper<Account, IAccountModel> {
  toDomain(model: IAccountModel): Account {
    return new Account(new UuidValueObject(model.id), model.name, model.version);
  }

  toPersistence(aggregate: Account): IAccountModel {
    return { id: aggregate.id.value, name: aggregate.name, version: aggregate.version };
  }
}

describe('IPersistenceMapper', () => {
  it('types toDomain and toPersistence with the model and the aggregate', () => {
    expectTypeOf<IPersistenceMapper<Account, IAccountModel>['toDomain']>()
      .parameter(0)
      .toEqualTypeOf<IAccountModel>();
    expectTypeOf<IPersistenceMapper<Account, IAccountModel>['toDomain']>()
      .returns.toEqualTypeOf<Account>();
    expectTypeOf<IPersistenceMapper<Account, IAccountModel>['toPersistence']>()
      .parameter(0)
      .toEqualTypeOf<Account>();
    expectTypeOf<IPersistenceMapper<Account, IAccountModel>['toPersistence']>()
      .returns.toEqualTypeOf<IAccountModel>();
  });

  it('round-trips an aggregate through the stored model preserving its state', () => {
    const mapper = new AccountMapper();
    const original = new Account(new UuidValueObject(ID), 'Acme', 3);

    const stored = mapper.toPersistence(original);
    const restored = mapper.toDomain(stored);

    expect(stored).toEqual({ id: ID, name: 'Acme', version: 3 });
    expect(restored.id.value).toBe(ID);
    expect(restored.name).toBe('Acme');
    expect(restored.version).toBe(3);
    expect(restored.equals(original)).toBe(true);
  });
});