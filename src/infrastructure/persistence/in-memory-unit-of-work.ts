import type { IUnitOfWork } from '../../application/persistence/unit-of-work.js';
import { UnitOfWorkNotActiveException } from './unit-of-work-not-active.exception.js';

/**
 * In-memory unit of work for tests and prototypes, in the same spirit as the in-memory buses and
 * repositories: one process, nothing survives a restart. The real "aggregate and its outbox
 * entries in one transaction" adapter ships with the event store (0.4.0, ADR-0015).
 *
 * Each `run` opens its own scope (a stack, so nested runs each get their own scope): the changes
 * registered inside the work commit in registration order when the work resolves; when the work
 * throws, the scope's changes are discarded and the error is rethrown unchanged. A commit that
 * itself throws propagates after the changes already committed in that scope; the remaining
 * changes of the scope do not run.
 */
export class InMemoryUnitOfWork implements IUnitOfWork {
  private readonly scopes: (() => void)[][] = [];

  /**
   * Adds a change to the transaction the current `run` is executing. Throws
   * `UnitOfWorkNotActiveException` outside any running work: a silent no-op would hide a wiring
   * bug.
   */
  registerChange(commit: () => void): void {
    const scope = this.scopes[this.scopes.length - 1];
    if (scope === undefined) throw new UnitOfWorkNotActiveException();
    scope.push(commit);
  }

  async run<T>(work: () => T | Promise<T>): Promise<T> {
    const scope: (() => void)[] = [];
    this.scopes.push(scope);
    let result: T;
    try {
      result = await work();
    } catch (error) {
      this.scopes.pop();
      throw error;
    }
    this.scopes.pop();
    for (const commit of scope) commit();
    return result;
  }
}