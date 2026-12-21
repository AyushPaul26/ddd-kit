import { describe, expect, it } from 'vitest';

import type { IExecutionContext, IHandledMessage } from './execution-context.js';
import type { IExecutionContextStore } from './execution-context-store.js';
import {
  configureExecutionContextStore,
  currentExecutionContext,
  currentHandledMessage,
  runWithMessage,
} from './execution-context-store.js';

const CONTEXT: IExecutionContext = {
  correlationId: 'corr-1',
  causationId: null,
  userId: 'user-1',
  tenantId: 'tenant-1',
};

const MESSAGE: IHandledMessage = { context: CONTEXT, messageId: 'message-1' };

const OTHER_CONTEXT: IExecutionContext = {
  correlationId: 'corr-2',
  causationId: 'cause-2',
  userId: null,
  tenantId: null,
};

const OTHER_MESSAGE: IHandledMessage = { context: OTHER_CONTEXT, messageId: 'message-2' };

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('default execution context store', () => {
  it('leaves nothing current outside a run', () => {
    expect(currentHandledMessage()).toBeUndefined();
    expect(currentExecutionContext()).toBeUndefined();
  });

  it('sets the message current for the whole synchronous run and clears it afterwards', () => {
    const seen: (IHandledMessage | undefined)[] = [];
    const result = runWithMessage(MESSAGE, () => {
      seen.push(currentHandledMessage());
      return 'done';
    });

    expect(result).toBe('done');
    expect(seen).toEqual([MESSAGE]);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('sets the message current across the awaits of an asynchronous run and restores it afterwards', async () => {
    const seen: (IHandledMessage | undefined)[] = [];
    const result = await runWithMessage(MESSAGE, async () => {
      seen.push(currentHandledMessage());
      await tick();
      seen.push(currentHandledMessage());
      return 'done';
    });

    expect(result).toBe('done');
    expect(seen).toEqual([MESSAGE, MESSAGE]);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('restores the enclosing message when a nested run finishes', () => {
    const seen: (string | null | undefined)[] = [];
    runWithMessage(MESSAGE, () => {
      seen.push(currentHandledMessage()?.messageId);
      runWithMessage(OTHER_MESSAGE, () => {
        seen.push(currentHandledMessage()?.messageId);
      });
      seen.push(currentHandledMessage()?.messageId);
    });

    expect(seen).toEqual(['message-1', 'message-2', 'message-1']);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('restores the previous value when a synchronous run throws', () => {
    const failure = new Error('out of stock');
    let thrown: unknown;
    try {
      runWithMessage(MESSAGE, () => {
        throw failure;
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBe(failure);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('restores the previous value when an asynchronous run rejects', async () => {
    const failure = new Error('out of stock');

    const rejected = runWithMessage(MESSAGE, async () => {
      throw failure;
    });

    await expect(rejected).rejects.toBe(failure);
    expect(currentHandledMessage()).toBeUndefined();
  });

  it('leaves nothing current once overlapping runs that finish in start order have both settled', async () => {
    let finishFirst: () => void = () => undefined;
    let finishSecond: () => void = () => undefined;
    const first = runWithMessage(MESSAGE, () => new Promise<void>((resolve) => (finishFirst = resolve)));
    const second = runWithMessage(OTHER_MESSAGE, () => new Promise<void>((resolve) => (finishSecond = resolve)));

    finishFirst();
    await first;
    finishSecond();
    await second;

    expect(currentHandledMessage()).toBeUndefined();
  });

  it('reads the context of the message being handled', () => {
    runWithMessage(MESSAGE, () => {
      expect(currentExecutionContext()).toEqual(CONTEXT);
    });
    expect(currentExecutionContext()).toBeUndefined();
  });
});

// Last in the file on purpose: it swaps the store for a stub and never restores it.
describe('configured execution context store', () => {
  it('routes every accessor and run through the configured store', () => {
    const runs: IHandledMessage[] = [];
    const stub: IExecutionContextStore = {
      run(message, fn) {
        runs.push(message);
        return fn();
      },
      current() {
        return runs.at(-1);
      },
    };
    configureExecutionContextStore(stub);

    const result = runWithMessage(MESSAGE, () => 'done');

    expect(result).toBe('done');
    expect(runs).toEqual([MESSAGE]);
    expect(currentHandledMessage()).toBe(MESSAGE);
    expect(currentExecutionContext()).toEqual(CONTEXT);
  });
});