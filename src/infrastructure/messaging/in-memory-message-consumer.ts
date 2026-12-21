import type { IntegrationEvent } from '../../application/events/integration-event.js';
import type { IMessageConsumer, MessageHandler } from '../../application/messages/message-consumer.js';

/** In-memory `IMessageConsumer`: stores one handler per event name and delivers events to it. */
export class InMemoryMessageConsumer implements IMessageConsumer {
  private readonly handlers = new Map<string, MessageHandler>();

  /** Throws when a different handler is already registered for `name`; the same handler again is a no-op. */
  register(name: string, handler: MessageHandler): void {
    const existing = this.handlers.get(name);
    if (existing !== undefined && existing !== handler) {
      throw new Error(`InMemoryMessageConsumer: a handler is already registered for event name "${name}"`);
    }
    this.handlers.set(name, handler);
  }

  /**
   * Delivers `event` to the handler registered for `event.name`, resolving with nothing when there
   * is none. A handler that throws or rejects propagates its original error object, unwrapped.
   */
  async deliver(event: IntegrationEvent): Promise<void> {
    const handler = this.handlers.get(event.name);
    if (handler === undefined) return;
    await handler(event);
  }
}