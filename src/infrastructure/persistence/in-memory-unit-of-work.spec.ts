import { describe, expect, it } from 'vitest';

import { InMemoryUnitOfWork } from './in-memory-unit-of-work.js';
import { UnitOfWorkNotActiveException } from './unit-of-work-not-active.exception.js';

describe('InMemoryUnitOfWork', () => {
  it('runs the changes registered inside the work in registration order when the work resolves', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];

    const result = await uow.run(async () => {
      log.push('work');
      uow.registerChange(() => log.push('first'));
      uow.registerChange(() => log.push('second'));
      return 'done';
    });

    expect(result).toBe('done');
    expect(log).toEqual(['work', 'first', 'second']);
  });

  it('commits the changes after synchronous work too', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];

    const result = uow.run(() => {
      uow.registerChange(() => log.push('commit'));
      return 42;
    });

    await expect(result).resolves.toBe(42);
    expect(log).toEqual(['commit']);
  });

  it('discards the changes when the work throws and rethrows the error unchanged', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const failure = new Error('work failed');

    await expect(
      uow.run(() => {
        uow.registerChange(() => log.push('commit'));
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual([]);
  });

  it('throws UnitOfWorkNotActiveException when a change is registered outside any running work', () => {
    const uow = new InMemoryUnitOfWork();

    let thrown: unknown;
    try {
      uow.registerChange(() => undefined);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(UnitOfWorkNotActiveException);
    expect(thrown).toMatchObject({ code: UnitOfWorkNotActiveException.CODE });
  });

  it('throws UnitOfWorkNotActiveException again once every work has settled', async () => {
    const uow = new InMemoryUnitOfWork();
    await uow.run(() => {
      uow.registerChange(() => undefined);
    });

    expect(() => uow.registerChange(() => undefined)).toThrow(UnitOfWorkNotActiveException);
  });

  it('gives each nested run its own scope: the inner changes commit when the inner run ends, the outer ones when the outer ends', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];

    const result = await uow.run(() => {
      uow.registerChange(() => log.push('outer'));
      return uow.run(() => {
        uow.registerChange(() => log.push('inner'));
        return 'inner-result';
      });
    });

    expect(result).toBe('inner-result');
    expect(log).toEqual(['inner', 'outer']);
  });

  it('discards only the inner scope when a nested run throws, leaving the outer changes to commit', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];

    await uow.run(async () => {
      uow.registerChange(() => log.push('outer'));
      await uow
        .run(() => {
          uow.registerChange(() => log.push('inner'));
          throw new Error('inner failed');
        })
        .catch(() => log.push('inner-discarded'));
    });

    expect(log).toEqual(['inner-discarded', 'outer']);
  });

  it('propagates a commit that throws after the changes already committed in that scope', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const failure = new Error('commit failed');

    await expect(
      uow.run(() => {
        uow.registerChange(() => log.push('first'));
        uow.registerChange(() => {
          throw failure;
        });
        uow.registerChange(() => log.push('third'));
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual(['first']);
  });
});