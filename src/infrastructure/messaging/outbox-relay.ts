import type { IDeadLetterQueue } from '../../application/messages/dead-letter-queue.js';
import type { IMessagePublisher } from '../../application/messages/message-publisher.js';
import type { IOutbox } from '../../application/messages/outbox.js';
import { RetryPolicy } from './retry-policy.js';

/** Retry policy used when the relay is built without one: three attempts, exponential backoff from 100ms. */
const DEFAULT_RETRY_POLICY = (): RetryPolicy =>
  new RetryPolicy({ maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000 });

/**
 * Reads the outbox's pending entries, publishes each one across the boundary and marks it sent —
 * delivery at least once
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md),
 * issue #35). A failed publication is retried with the injected `RetryPolicy`; when the attempts run
 * out, the message ends in the dead letter queue with its last error and attempt count, and the
 * entry is discarded so the relay does not reprocess it forever. No failure is swallowed: with a
 * dead letter queue configured, `relay()` resolves even when a publication fails — the failure ends
 * in the DLQ. Without one, a final failure propagates to the caller and the entry stays pending for
 * the next relay, because dropping it would swallow the failure.
 */
export class OutboxRelay {
  private readonly retryPolicy: RetryPolicy;
  private readonly deadLetterQueue: IDeadLetterQueue | undefined;

  constructor(
    private readonly outbox: IOutbox,
    private readonly publisher: IMessagePublisher,
    retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY(),
    deadLetterQueue?: IDeadLetterQueue,
  ) {
    this.retryPolicy = retryPolicy;
    this.deadLetterQueue = deadLetterQueue;
  }

  /**
   * Publishes every pending entry in append order: success marks the entry sent; a final failure
   * records the dead letter message and discards the entry. Resolves when a failed publication ends
   * in the dead letter queue; propagates the last error only when no dead letter queue is configured.
   */
  async relay(): Promise<void> {
    const pending = await this.outbox.readPending();
    for (const entry of pending) {
      let attempts = 0;
      try {
        await this.retryPolicy.execute(async () => {
          attempts += 1;
          await this.publisher.publish(entry.event);
        });
      } catch (error) {
        if (this.deadLetterQueue === undefined) throw error;
        await this.deadLetterQueue.record({ event: entry.event, lastError: error, attempts });
        await this.outbox.discard(entry.id);
        continue;
      }
      await this.outbox.markSent(entry.id);
    }
  }
}