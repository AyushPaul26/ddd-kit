import { describe, expect, it, vi } from 'vitest';
import type { IInbox } from '../../application/messages/inbox.js';
import { dispatchIdempotently } from './idempotent-dispatch.js';

/** Minimal in-memory inbox: transport may not import infrastructure, so the spec keeps its own. */
class FakeInbox implements IInbox {
  readonly processed = new Set<string>();

  async isProcessed(eventId: string): Promise<boolean> {
    return this.processed.has(eventId);
  }

  async markProcessed(eventId: string): Promise<void> {
    this.processed.add(eventId);
  }
}

describe('dispatchIdempotently', () => {
  it('dispatches normally when the request carries no Idempotency-Key header', async () => {
    const inbox = new FakeInbox();
    const dispatch = vi.fn(async () => 'order-1');

    const result = await dispatchIdempotently({ 'content-type': 'application/json' }, inbox, dispatch);

    expect(result).toEqual({ dispatched: true, result: 'order-1' });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(inbox.processed.size).toBe(0);
  });

  it('dispatches on the first use of a key and marks it processed', async () => {
    const inbox = new FakeInbox();
    const dispatch = vi.fn(async () => 'order-1');

    const result = await dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch);

    expect(result).toEqual({ dispatched: true, result: 'order-1' });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(inbox.processed).toContain('key-1');
  });

  it('does not dispatch again when the same key arrives a second time', async () => {
    const inbox = new FakeInbox();
    const dispatch = vi.fn(async () => 'order-1');

    const first = await dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch);
    const second = await dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch);

    expect(first).toEqual({ dispatched: true, result: 'order-1' });
    expect(second).toEqual({ dispatched: false });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('looks the header up case-insensitively, whatever casing or list form it arrives in', async () => {
    const inbox = new FakeInbox();
    const dispatch = vi.fn(async () => 'order-1');

    const first = await dispatchIdempotently({ 'idempotency-key': ['key-1'] }, inbox, dispatch);
    const second = await dispatchIdempotently({ 'IDEMPOTENCY-KEY': 'key-1' }, inbox, dispatch);
    const third = await dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch);

    expect(first).toEqual({ dispatched: true, result: 'order-1' });
    expect(second).toEqual({ dispatched: false });
    expect(third).toEqual({ dispatched: false });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('leaves the key unmarked when dispatch fails, so a retry runs the command again', async () => {
    const inbox = new FakeInbox();
    const failure = new Error('boom');
    const dispatch = vi.fn(async (): Promise<string> => {
      throw failure;
    });

    await expect(dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch)).rejects.toBe(failure);
    expect(inbox.processed.size).toBe(0);

    dispatch.mockResolvedValueOnce('order-1');
    const retry = await dispatchIdempotently({ 'Idempotency-Key': 'key-1' }, inbox, dispatch);

    expect(retry).toEqual({ dispatched: true, result: 'order-1' });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });
});