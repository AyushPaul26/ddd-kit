import type { IExecutionContext, IHandledMessage } from './execution-context.js';

/**
 * Port that carries the handled message around the execution of a handler, so events and
 * middlewares read the context through `currentHandledMessage()` / `currentExecutionContext()`
 * instead of receiving it by hand. The default store is portable (a list of the runs in progress); runtimes with
 * `AsyncLocalStorage`, such as Node, can configure a store that also isolates concurrent runs.
 */
export interface IExecutionContextStore {
  /** Runs `fn` with `message` as the current handled message, restoring whatever was current before. */
  run<T>(message: IHandledMessage, fn: () => T | Promise<T>): T | Promise<T>;
  /** The message being handled right now, or undefined when no message is being handled. */
  current(): IHandledMessage | undefined;
}

/**
 * Default portable store: it keeps the runs still in progress, in start order, and reports the
 * message of the latest one. Each run removes its own entry when it settles, whatever the order, so
 * nested runs restore the enclosing message and nothing stays current once every run has settled.
 * Limitation: overlapping runs share one list, so while they overlap a run can read the message of
 * another run that started after it; configure an `AsyncLocalStorage` store on runtimes that have one.
 */
class SlotExecutionContextStore implements IExecutionContextStore {
  private readonly active: { readonly message: IHandledMessage }[] = [];

  run<T>(message: IHandledMessage, fn: () => T | Promise<T>): T | Promise<T> {
    // A fresh entry per run, so a run removes its own entry even when another run carries the same message.
    const entry = { message };
    this.active.push(entry);
    const settle = (): void => {
      const index = this.active.lastIndexOf(entry);
      if (index !== -1) this.active.splice(index, 1);
    };
    let result: T | Promise<T>;
    try {
      result = fn();
    } catch (error) {
      settle();
      throw error;
    }
    if (result instanceof Promise) return result.finally(settle);
    settle();
    return result;
  }

  current(): IHandledMessage | undefined {
    return this.active.at(-1)?.message;
  }
}

let store: IExecutionContextStore = new SlotExecutionContextStore();

/** Replaces the store that carries the handled message, for example with the `AsyncLocalStorage` one on Node. Call it once, at the composition root. */
export function configureExecutionContextStore(next: IExecutionContextStore): void {
  store = next;
}

/** Runs `fn` with `message` as the handled message current during the run; the previous value is restored when it ends. */
export function runWithMessage<T>(message: IHandledMessage, fn: () => T | Promise<T>): T | Promise<T> {
  return store.run(message, fn);
}

/** The message being handled right now, or undefined when no message is being handled. */
export function currentHandledMessage(): IHandledMessage | undefined {
  return store.current();
}

/** The execution context of the message being handled, or undefined when no message is being handled. */
export function currentExecutionContext(): IExecutionContext | undefined {
  return store.current()?.context;
}