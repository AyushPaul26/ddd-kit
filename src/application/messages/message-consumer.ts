import type { IntegrationEvent } from '../events/integration-event.js';

/** What a consumer calls for a delivered event: it may work synchronously or asynchronously. */
export type MessageHandler = (event: IntegrationEvent) => void | Promise<void>;

/**
 * Port that receives integration events and routes each one to the handler registered for its
 * `name` ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 * Transport and inbox adapters (#33-#36) deliver through this port after reconstructing the event.
 *
 * A failing handler is never swallowed: when a handler throws or rejects, `deliver` rejects with
 * the original error object, mirroring the event bus "stops at the first handler that throws", so
 * the caller (and later the inbox) can see the failure and act on it.
 */
export interface IMessageConsumer {
  /**
   * Registers `handler` for the event `name`. Registering a different handler for a name that
   * already has one is a wiring mistake: implementations throw. Registering the same handler again
   * is a no-op.
   */
  register(name: string, handler: MessageHandler): void;

  /**
   * Delivers `event` to the handler registered for `event.name` and resolves with nothing once the
   * handler settles. When no handler is registered for the name, `deliver` calls nothing and
   * resolves: a consumer tolerates events it is not interested in, as `IEventBus` accepts events
   * nobody handles. When the handler throws or rejects, `deliver` rejects with the original error
   * object, unwrapped.
   */
  deliver(event: IntegrationEvent): Promise<void>;
}