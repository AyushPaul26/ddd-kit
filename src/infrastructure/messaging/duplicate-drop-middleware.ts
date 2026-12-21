import type { IntegrationEvent } from '../../application/events/integration-event.js';
import type { IInbox } from '../../application/messages/inbox.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';

/**
 * Drops integration events that were already processed ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md),
 * issue #36): delivery is at least once, so the same `eventId` can arrive again, and this
 * middleware resolves the duplicate before the handler runs — it never calls `next` for a dropped
 * event. A fresh event passes through; its `eventId` is marked processed only once the rest of the
 * chain and the handler succeed (`next` resolves), which is how the bus reports handler success. A
 * failing handler propagates its error unchanged and leaves the id unmarked, so a redelivery
 * retries it instead of dropping it. The same holds if `markProcessed` itself fails after the
 * handler succeeded: its rejection propagates and the id stays unmarked, so the redelivery
 * re-runs the handler — at-least-once semantics, and another reason handlers should be idempotent.
 *
 * Sequential-delivery assumption: the drop guarantee covers sequential redeliveries. Concurrent
 * deliveries of the same `eventId` may both pass `isProcessed` before either is marked, and both
 * reach the handler; handlers should be idempotent, or the inbox adapter must provide atomic
 * claim semantics.
 *
 * The middleware carries one `IntegrationEvent` per invocation, not the batch the event bus hands
 * to `publish` middleware: the chain's `next` takes no arguments and closes over the original
 * message, so a batch-carrying middleware could not drop individual events from what the handler
 * sees. Register it on the pipeline that delivers one integration event at a time.
 */
export class DuplicateDropEventBusMiddleware implements IBusMiddleware<IntegrationEvent, unknown> {
  constructor(private readonly inbox: IInbox) {}

  async handle(event: IntegrationEvent, next: () => Promise<unknown>): Promise<unknown> {
    if (await this.inbox.isProcessed(event.eventId)) return undefined;
    const result = await next();
    await this.inbox.markProcessed(event.eventId);
    return result;
  }
}