import { describe, expect, it } from 'vitest';

import { generateIntegrationEvent, type IntegrationEvent } from '../../application/events/integration-event.js';
import { InMemoryDeadLetterQueue } from './in-memory-dead-letter-queue.js';
import { InMemoryOutbox } from './in-memory-outbox.js';
import { InMemoryUnitOfWork } from '../persistence/in-memory-unit-of-work.js';
import { OutboxRelay } from './outbox-relay.js';
import { RetryPolicy } from './retry-policy.js';
import type { IMessagePublisher } from '../../application/messages/message-publisher.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

function integrationEvent(name: string): IntegrationEvent {
  return generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: { sku: name } });
}

/** Publisher that records what it was asked to publish and runs a per-test behavior on each publish. */
class StubPublisher implements IMessagePublisher {
  readonly published: IntegrationEvent[] = [];

  constructor(private readonly onPublish: (attempt: number) => void = () => undefined) {}

  async publish(event: IntegrationEvent): Promise<void> {
    this.published.push(event);
    this.onPublish(this.published.length);
  }
}

/** Retry policy with zero jitter and a sleep that records delays instead of waiting: no real timers. */
function deterministicRetryPolicy(maxAttempts: number, sleep: (delayMs: number) => Promise<void>): RetryPolicy {
  return new RetryPolicy({ maxAttempts, baseDelayMs: 100, maxDelayMs: 10_000, jitterRatio: 0, sleep });
}

async function appendEntries(count: number, outbox: InMemoryOutbox, uow: InMemoryUnitOfWork): Promise<void> {
  await uow.run(async () => {
    for (let index = 1; index <= count; index += 1) {
      await outbox.append(integrationEvent(`ORDER_PLACED_${index}`));
    }
  });
}

describe('OutboxRelay', () => {
  it('publishes each pending entry and marks it sent on success', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const publisher = new StubPublisher();
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(3, async () => undefined), dlq);
    await appendEntries(1, outbox, uow);

    await relay.relay();

    expect(publisher.published.map((event) => event.name)).toEqual(['ORDER_PLACED_1']);
    expect(await outbox.readPending()).toEqual([]);
    expect(dlq.readAll()).toEqual([]);
  });

  it('publishes every pending entry in append order', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const publisher = new StubPublisher();
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(3, async () => undefined), dlq);
    await appendEntries(3, outbox, uow);

    await relay.relay();

    expect(publisher.published.map((event) => event.name)).toEqual([
      'ORDER_PLACED_1',
      'ORDER_PLACED_2',
      'ORDER_PLACED_3',
    ]);
    expect(await outbox.readPending()).toEqual([]);
  });

  it('retries a transient failure and marks the entry sent once the publisher recovers', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const transient = new Error('broker down');
    const publisher = new StubPublisher((attempt) => {
      if (attempt === 1) throw transient;
    });
    const dlq = new InMemoryDeadLetterQueue();
    const delays: number[] = [];
    const relay = new OutboxRelay(
      outbox,
      publisher,
      deterministicRetryPolicy(3, async (delayMs) => {
        delays.push(delayMs);
      }),
      dlq,
    );
    await appendEntries(1, outbox, uow);

    await relay.relay();

    expect(publisher.published).toHaveLength(2);
    expect(delays).toEqual([100]);
    expect(await outbox.readPending()).toEqual([]);
    expect(dlq.readAll()).toEqual([]);
  });

  it('does not republish an entry already marked sent by a previous relay', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const publisher = new StubPublisher();
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(3, async () => undefined), dlq);
    await appendEntries(1, outbox, uow);

    await relay.relay();
    await relay.relay();

    expect(publisher.published).toHaveLength(1);
  });

  it('records the dead letter message with the publisher error and the final attempt count, then discards the entry, without rejecting', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const failure = new Error('broker down');
    const publisher = new StubPublisher(() => {
      throw failure;
    });
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(3, async () => undefined), dlq);
    const event = integrationEvent('ORDER_PLACED');
    await uow.run(() => outbox.append(event));

    await expect(relay.relay()).resolves.toBeUndefined();

    expect(publisher.published).toHaveLength(3);
    const recorded = dlq.readAll();
    expect(recorded).toHaveLength(1);
    const [message] = recorded;
    if (message === undefined) throw new Error('expected one dead letter message');
    expect(message.event).toBe(event);
    expect(message.lastError).toBe(failure);
    expect(message.attempts).toBe(3);
    expect(await outbox.readPending()).toEqual([]);
  });

  it('preserves a failure that is not an Error in the dead letter message', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const failure = 'broker exploded';
    const publisher = new StubPublisher(() => {
      throw failure;
    });
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(2, async () => undefined), dlq);
    await appendEntries(1, outbox, uow);

    await relay.relay();

    const recorded = dlq.readAll();
    expect(recorded).toHaveLength(1);
    const [message] = recorded;
    if (message === undefined) throw new Error('expected one dead letter message');
    expect(message.lastError).toBe(failure);
    expect(message.attempts).toBe(2);
    expect(await outbox.readPending()).toEqual([]);
  });

  it('never publishes an entry whose unit of work was rolled back', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const publisher = new StubPublisher();
    const dlq = new InMemoryDeadLetterQueue();
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(3, async () => undefined), dlq);

    await uow
      .run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
        throw new Error('work failed');
      })
      .catch(() => undefined);

    await relay.relay();

    expect(publisher.published).toEqual([]);
    expect(dlq.readAll()).toEqual([]);
    expect(await outbox.readPending()).toEqual([]);
  });

  it('propagates the last error and leaves the entry pending when no dead letter queue is configured', async () => {
    const uow = new InMemoryUnitOfWork();
    const outbox = new InMemoryOutbox(uow);
    const failure = new Error('broker down');
    const publisher = new StubPublisher(() => {
      throw failure;
    });
    const relay = new OutboxRelay(outbox, publisher, deterministicRetryPolicy(2, async () => undefined));
    await appendEntries(1, outbox, uow);

    await expect(relay.relay()).rejects.toBe(failure);

    expect(publisher.published).toHaveLength(2);
    const pending = await outbox.readPending();
    expect(pending).toHaveLength(1);
    expect(pending.map((entry) => entry.event.name)).toEqual(['ORDER_PLACED_1']);
  });
});