import { assertValidDeadLetterMessage, type IDeadLetterMessage, type IDeadLetterQueue } from '../../application/messages/dead-letter-queue.js';

/**
 * In-memory `IDeadLetterQueue`: stores the messages that ran out of attempts instead of dropping
 * them, so tests and later the inbox can inspect what never got through (no failure is swallowed).
 */
export class InMemoryDeadLetterQueue implements IDeadLetterQueue {
  private readonly entries: IDeadLetterMessage[] = [];

  /** Records the message, rejecting without storing anything when it carries no event or bad attempts. */
  async record(message: IDeadLetterMessage): Promise<void> {
    assertValidDeadLetterMessage(message);
    this.entries.push(message);
  }

  /** Snapshot of the recorded messages, in record order; later records do not change earlier snapshots. */
  readAll(): readonly IDeadLetterMessage[] {
    return [...this.entries];
  }
}