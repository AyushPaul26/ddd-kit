import { AsyncLocalStorage } from 'node:async_hooks';

import type { IUnitOfWork } from '../../application/persistence/unit-of-work.js';
import { UnitOfWorkNotActiveException } from './unit-of-work-not-active.exception.js';

/** The changes of one `run`; closed once its work settles, so late code cannot add to it. */
interface IScope {
  readonly changes: (() => unknown)[];
  open: boolean;
  /** The run this one joins; undefined for a top-level run. */
  readonly outer: IScope | undefined;
}

/**
 * In-memory unit of work for tests and prototypes, in the same spirit as the in-memory buses and
 * repositories: one process, nothing survives a restart. The real "aggregate and its outbox
 * entries in one transaction" adapter ships with the event store (0.4.0, ADR-0015).
 *
 * Each `run` owns its scope, carried with `AsyncLocalStorage` (`node:async_hooks`), so overlapping
 * runs never see each other's changes. The changes registered inside the work commit in
 * registration order when the work resolves, waiting for each asynchronous change. When the work
 * throws, the scope's changes are discarded and the error is rethrown unchanged. A commit that
 * throws or rejects propagates after the changes already committed in that scope; the remaining
 * changes of the scope do not run.
 *
 * A `run` inside another one joins it: when the inner work resolves, its changes pass to the outer
 * scope and commit or are discarded with it; when the inner work throws, only its own changes are
 * discarded. Await the inner run: one that ends with changes after the outer run has settled
 * rejects with `UnitOfWorkNotActiveException`. A run started once every outer run has settled is a
 * top-level one.
 */
export class InMemoryUnitOfWork implements IUnitOfWork {
  private readonly scopes = new AsyncLocalStorage<IScope>();

  /**
   * Adds a synchronous or asynchronous change to the transaction the current `run` is executing.
   * Its return value is ignored after settling. Throws `UnitOfWorkNotActiveException` outside
   * any running work: a silent no-op would hide a wiring bug.
   */
  registerChange(commit: () => unknown): void {
    const scope = this.scopes.getStore();
    if (scope?.open !== true) throw new UnitOfWorkNotActiveException();
    scope.changes.push(commit);
  }

  async run<T>(work: () => T | Promise<T>): Promise<T> {
    let outer = this.scopes.getStore();
    while (outer?.open === false) outer = outer.outer;
    const scope: IScope = { changes: [], open: true, outer };
    let result: T;
    try {
      result = await this.scopes.run(scope, work);
    } finally {
      scope.open = false;
    }
    if (outer === undefined) {
      for (const commit of scope.changes) {
        const committed = commit();
        // Only suspend for a promise-like result; synchronous changes must not
        // expose a partially committed scope to another microtask.
        if (
          committed !== null &&
          (typeof committed === 'object' || typeof committed === 'function') &&
          'then' in committed &&
          typeof committed.then === 'function'
        ) {
          await committed;
        }
      }
    } else if (scope.changes.length > 0) {
      if (!outer.open) throw new UnitOfWorkNotActiveException();
      outer.changes.push(...scope.changes);
    }
    return result;
  }
}
