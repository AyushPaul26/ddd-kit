import { describe, expect, it } from 'vitest';

import type { IExecutionContext, IHandledMessage } from '../../application/execution-context/execution-context.js';
import { AsyncLocalStorageExecutionContextStore } from './async-local-storage-execution-context-store.js';

const CONTEXT_A: IExecutionContext = {
  correlationId: 'corr-a',
  causationId: null,
  userId: 'user-a',
  tenantId: 'tenant-a',
};

const MESSAGE_A: IHandledMessage = { context: CONTEXT_A, messageId: 'message-a' };

const CONTEXT_B: IExecutionContext = {
  correlationId: 'corr-b',
  causationId: 'cause-b',
  userId: null,
  tenantId: 'tenant-b',
};

const MESSAGE_B: IHandledMessage = { context: CONTEXT_B, messageId: 'message-b' };

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('AsyncLocalStorageExecutionContextStore', () => {
  it('leaves nothing current outside a run', () => {
    const store = new AsyncLocalStorageExecutionContextStore();

    expect(store.current()).toBeUndefined();
  });

  it('keeps each concurrent run on its own message while the two interleave', async () => {
    const store = new AsyncLocalStorageExecutionContextStore();
    const seenA: (IHandledMessage | undefined)[] = [];
    const seenB: (IHandledMessage | undefined)[] = [];

    const runA = store.run(MESSAGE_A, async () => {
      seenA.push(store.current());
      await tick();
      seenA.push(store.current());
      await tick();
      seenA.push(store.current());
      return 'a';
    });
    const runB = store.run(MESSAGE_B, async () => {
      seenB.push(store.current());
      await tick();
      seenB.push(store.current());
      await tick();
      seenB.push(store.current());
      return 'b';
    });

    expect(await Promise.all([runA, runB])).toEqual(['a', 'b']);
    expect(seenA).toEqual([MESSAGE_A, MESSAGE_A, MESSAGE_A]);
    expect(seenB).toEqual([MESSAGE_B, MESSAGE_B, MESSAGE_B]);
    expect(store.current()).toBeUndefined();
  });

  it('returns to the enclosing message when a nested run finishes', () => {
    const store = new AsyncLocalStorageExecutionContextStore();
    const seen: (string | null | undefined)[] = [];

    store.run(MESSAGE_A, () => {
      store.run(MESSAGE_B, () => {
        seen.push(store.current()?.messageId);
      });
      seen.push(store.current()?.messageId);
    });

    expect(seen).toEqual(['message-b', 'message-a']);
    expect(store.current()).toBeUndefined();
  });

  it('propagates what the run throws and leaves nothing current afterwards', async () => {
    const store = new AsyncLocalStorageExecutionContextStore();
    const failure = new Error('out of stock');

    const rejected = store.run(MESSAGE_A, async () => {
      throw failure;
    });

    await expect(rejected).rejects.toBe(failure);
    expect(store.current()).toBeUndefined();
  });
});