/**
 * The transaction a command runs in (ADR-0015). `run(work)` opens a scope, awaits `work` and
 * commits the changes registered inside it; when `work` throws, the changes are discarded and
 * the error propagates. Real adapters store the aggregate and its outbox entries in one
 * transaction; the kit ships an in-memory one for tests and prototypes.
 */
export interface IUnitOfWork {
  run<T>(work: () => T | Promise<T>): Promise<T>;
}