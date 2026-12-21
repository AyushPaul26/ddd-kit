import { describe, expect, it } from 'vitest';

import { generateIntegrationEvent, type IntegrationEvent } from '../../application/events/integration-event.js';
import type { IDeadLetterMessage, IDeadLetterQueue } from '../../application/messages/dead-letter-queue.js';
import { InMemoryDeadLetterQueue } from './in-memory-dead-letter-queue.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

function integrationEvent(name: string): IntegrationEvent {
  return generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: { sku: name } });
}

function deadLetter(overrides: Partial<IDeadLetterMessage> = {}): IDeadLetterMessage {
  return {
    event: integrationEvent('ORDER_PLACED'),
    lastError: new Error('mail server down'),
    attempts: 3,
    ...overrides,
  };
}

// Compile-time conformance: the in-memory adapter implements its port.
const queue: IDeadLetterQueue = new InMemoryDeadLetterQueue();

describe('InMemoryDeadLetterQueue', () => {
  it('resolves when it records a message that ran out of attempts', async () => {
    await expect(queue.record(deadLetter())).resolves.toBeUndefined();
  });

  it('stores the message, the last error and the number of attempts', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    const message = deadLetter();

    await inMemory.record(message);

    const [recorded] = inMemory.readAll();
    expect(inMemory.readAll()).toHaveLength(1);
    expect(recorded).toEqual(message);
    expect(recorded?.event).toBe(message.event);
    expect(recorded?.lastError).toBe(message.lastError);
  });

  it('records messages in record order, each exactly once', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    const first = deadLetter({ event: integrationEvent('ORDER_PLACED') });
    const second = deadLetter({ event: integrationEvent('ORDER_CANCELLED'), attempts: 5 });

    await inMemory.record(first);
    await inMemory.record(second);

    expect(inMemory.readAll()).toEqual([first, second]);
  });

  it('hands out a snapshot: later records do not change an earlier one', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    await inMemory.record(deadLetter());
    const snapshot = inMemory.readAll();

    await inMemory.record(deadLetter({ event: integrationEvent('ORDER_CANCELLED') }));

    expect(snapshot).toHaveLength(1);
    expect(inMemory.readAll()).toHaveLength(2);
  });

  it('preserves a failure that is not an Error, so no failure is swallowed', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    const message = deadLetter({ lastError: 'mail server down' });

    await inMemory.record(message);

    expect(inMemory.readAll()[0]?.lastError).toBe('mail server down');
  });

  it('rejects an attempts count that is not an integer >= 1 and records nothing', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    const invalidAttempts: unknown[] = [0, -1, 1.5, Number.NaN, '3', undefined];

    for (const attempts of invalidAttempts) {
      const message = { ...deadLetter(), attempts } as IDeadLetterMessage;
      await expect(inMemory.record(message)).rejects.toThrow('attempts to be an integer >= 1');
    }

    expect(inMemory.readAll()).toHaveLength(0);
  });

  it('rejects a message without an integration event and records nothing', async () => {
    const inMemory = new InMemoryDeadLetterQueue();
    const message = { ...deadLetter(), event: undefined } as unknown as IDeadLetterMessage;

    await expect(inMemory.record(message)).rejects.toThrow('a message with an integration event');

    expect(inMemory.readAll()).toHaveLength(0);
  });
});