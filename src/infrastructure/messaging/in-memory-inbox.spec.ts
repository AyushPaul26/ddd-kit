import { describe, expect, it } from 'vitest';

import type { IInbox } from '../../application/messages/inbox.js';
import { InMemoryInbox } from './in-memory-inbox.js';

const EVENT_ID = '0194a4a4-0000-7000-8000-000000000000';
const OTHER_EVENT_ID = '0194a4a4-0000-7000-8000-000000000001';

// Compile-time conformance: the in-memory adapter implements its port.
const inbox: IInbox = new InMemoryInbox();

describe('InMemoryInbox', () => {
  it('implements the IInbox port', () => {
    expect(inbox).toBeDefined();
  });

  it('reports an eventId nobody marked as not processed', async () => {
    await expect(inbox.isProcessed(EVENT_ID)).resolves.toBe(false);
  });

  it('reports an eventId as processed once marked', async () => {
    const fresh = new InMemoryInbox();

    await fresh.markProcessed(EVENT_ID);

    await expect(fresh.isProcessed(EVENT_ID)).resolves.toBe(true);
  });

  it('marks the same eventId twice idempotently: still processed and no error', async () => {
    const fresh = new InMemoryInbox();

    await fresh.markProcessed(EVENT_ID);
    await expect(fresh.markProcessed(EVENT_ID)).resolves.toBeUndefined();

    await expect(fresh.isProcessed(EVENT_ID)).resolves.toBe(true);
  });

  it('keeps marks independent: one eventId does not mark another', async () => {
    const fresh = new InMemoryInbox();

    await fresh.markProcessed(EVENT_ID);

    await expect(fresh.isProcessed(OTHER_EVENT_ID)).resolves.toBe(false);
  });
});