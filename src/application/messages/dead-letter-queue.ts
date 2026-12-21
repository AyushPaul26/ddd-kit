import type { IntegrationEvent } from '../events/integration-event.js';

/**
 * A message that ran out of attempts, as recorded in the dead letter queue
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 */
export interface IDeadLetterMessage {
  /** The integration event that ran out of attempts. */
  readonly event: IntegrationEvent;
  /**
   * The error of the last failed attempt, propagated unwrapped: typed as `unknown`, as `catch` sees
   * it, so a failure that is not an `Error` is preserved too and no failure is swallowed.
   */
  readonly lastError: unknown;
  /**
   * Attempts made before giving up, counted the way `RetryPolicy` counts them: 1-based, the first
   * attempt included. Must be an integer >= 1.
   */
  readonly attempts: number;
}

/**
 * Port that receives the integration events that run out of attempts
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)):
 * a message is published, retried, or dead lettered, so no failure is swallowed. The relay (#35)
 * and the consumer record through this port once a `RetryPolicy` exhausts its attempts; tests and
 * later inbox work read the recorded entries to inspect what never got through.
 */
export interface IDeadLetterQueue {
  /**
   * Records `message` — the event, its last error and the attempts made — so it can be inspected
   * and replayed later. Resolves with nothing once the message has been recorded. Implementations
   * throw when `message` carries no integration event or `attempts` is not an integer >= 1, and a
   * rejected record leaves the queue unchanged: losing the message would swallow the failure.
   */
  record(message: IDeadLetterMessage): Promise<void>;

  /**
   * Snapshot of the recorded messages, in record order; later records do not change earlier
   * snapshots.
   */
  readAll(): readonly IDeadLetterMessage[];
}

/**
 * Validates a message against the port contract: it must carry an integration event and `attempts`
 * must be an integer >= 1. Implementations may use it in `record` to reject invalid input with a
 * `TypeError` before storing anything, leaving the queue unchanged: losing the message would swallow
 * the failure.
 */
export function assertValidDeadLetterMessage(message: IDeadLetterMessage): void {
  if (message === null || typeof message !== 'object' || message.event === undefined || typeof message.event !== 'object') {
    throw new TypeError('assertValidDeadLetterMessage: requires a message with an integration event');
  }
  if (!Number.isInteger(message.attempts) || message.attempts < 1) {
    throw new TypeError('assertValidDeadLetterMessage: requires attempts to be an integer >= 1');
  }
}