import { describe, expect, it } from 'vitest';

import { InMemoryUnitOfWork } from './in-memory-unit-of-work.js';
import { UnitOfWorkNotActiveException } from './unit-of-work-not-active.exception.js';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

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

  it('awaits an asynchronous commit before starting the next or resolving the run', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const gate = deferred();

    const pending = uow.run(() => {
      uow.registerChange(async () => {
        log.push('first-start');
        await gate.promise;
        log.push('first-end');
      });
      uow.registerChange(() => log.push('second'));
      return 'done';
    });

    try {
      await Promise.resolve();
      expect([...log]).toEqual(['first-start']);
    } finally {
      gate.resolve();
      await pending;
    }

    await expect(pending).resolves.toBe('done');
    expect(log).toEqual(['first-start', 'first-end', 'second']);
  });

  it('keeps synchronous commits together before another microtask can observe them', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    let observed: string[] = [];

    await uow.run(() => {
      uow.registerChange(() => {
        log.push('first');
        queueMicrotask(() => {
          observed = [...log];
        });
      });
      uow.registerChange(() => log.push('second'));
    });

    expect(observed).toEqual(['first', 'second']);
  });

  it('propagates an asynchronous commit rejection and leaves later commits unrun', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const failure = new Error('async commit failed');
    const rejected = Promise.reject(failure);
    // Handle the source rejection independently: the assertion is about run().
    void rejected.catch(() => undefined);

    await expect(
      uow.run(() => {
        uow.registerChange(() => log.push('first'));
        uow.registerChange(() => rejected);
        uow.registerChange(() => log.push('third'));
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual(['first']);
    expect(() => uow.registerChange(() => undefined)).toThrow(UnitOfWorkNotActiveException);
  });

  it('waits for a nested asynchronous change at the outer commit, in registration order', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];

    await uow.run(async () => {
      await uow.run(() => {
        uow.registerChange(async () => {
          await Promise.resolve();
          log.push('inner');
        });
      });
      expect(log).toEqual([]);
      uow.registerChange(() => log.push('outer'));
    });

    expect(log).toEqual(['inner', 'outer']);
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

  it('joins a nested run to the outer one: its changes commit when the outer run ends, after the changes registered before', async () => {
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
    expect(log).toEqual(['outer', 'inner']);
  });

  it('discards the changes of a nested run that succeeded when the outer run throws later', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const failure = new Error('outer failed');

    await expect(
      uow.run(async () => {
        await uow.run(() => uow.registerChange(() => log.push('inner')));
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual([]);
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

  it('commits each overlapping run its own changes and discards only those of the run that throws', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const bothStarted = deferred();

    const committed = uow.run(async () => {
      await bothStarted.promise;
      uow.registerChange(() => log.push('committed'));
    });
    const rolledBack = uow.run(async () => {
      bothStarted.resolve();
      await Promise.resolve();
      uow.registerChange(() => log.push('rolled-back'));
      throw new Error('work failed');
    });

    const results = await Promise.allSettled([committed, rolledBack]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
    expect(log).toEqual(['committed']);
  });

  it('throws UnitOfWorkNotActiveException for a change registered by code that outlived its run', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const settled = deferred();
    let late: Promise<void> = Promise.resolve();

    await uow.run(() => {
      late = settled.promise.then(() => uow.registerChange(() => log.push('late')));
    });
    settled.resolve();

    await expect(late).rejects.toThrow(UnitOfWorkNotActiveException);
    expect(log).toEqual([]);
  });

  it('rejects a nested run that ends after its outer run instead of losing its changes silently', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const settled = deferred();
    let inner: Promise<void> = Promise.resolve();

    await uow.run(() => {
      inner = uow.run(async () => {
        uow.registerChange(() => log.push('inner'));
        await settled.promise;
      });
    });
    settled.resolve();

    await expect(inner).rejects.toThrow(UnitOfWorkNotActiveException);
    expect(log).toEqual([]);
  });

  it('joins the run still open when the nested run that started the code has already settled', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const settled = deferred();
    const failure = new Error('outer failed');

    await expect(
      uow.run(async () => {
        let next: Promise<void> = Promise.resolve();
        await uow.run(() => {
          next = settled.promise.then(() => uow.run(() => uow.registerChange(() => log.push('next'))));
        });
        settled.resolve();
        await next;
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(log).toEqual([]);
  });

  it('commits on its own a run started by code that outlived an earlier run', async () => {
    const uow = new InMemoryUnitOfWork();
    const log: string[] = [];
    const settled = deferred();
    let next: Promise<void> = Promise.resolve();

    await uow.run(() => {
      next = settled.promise.then(() => uow.run(() => uow.registerChange(() => log.push('next'))));
    });
    settled.resolve();
    await next;

    expect(log).toEqual(['next']);
  });
});
