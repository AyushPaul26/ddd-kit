import { AsyncLocalStorage } from 'node:async_hooks';

import type { IHandledMessage } from '../../application/execution-context/execution-context.js';
import type { IExecutionContextStore } from '../../application/execution-context/execution-context-store.js';

/**
 * Store that carries the handled message with `AsyncLocalStorage`: every run, including
 * interleaved concurrent ones, keeps its own message, so a dispatch never misattributes another
 * one. Node-only (`node:async_hooks`); runtimes without it keep the portable default store.
 * Enable it once at the composition root:
 * `configureExecutionContextStore(new AsyncLocalStorageExecutionContextStore())`.
 */
export class AsyncLocalStorageExecutionContextStore implements IExecutionContextStore {
  private readonly storage = new AsyncLocalStorage<IHandledMessage>();

  run<T>(message: IHandledMessage, fn: () => T | Promise<T>): T | Promise<T> {
    return this.storage.run(message, fn);
  }

  current(): IHandledMessage | undefined {
    return this.storage.getStore();
  }
}