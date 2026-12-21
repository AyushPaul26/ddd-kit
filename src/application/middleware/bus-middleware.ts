/**
 * Cross-cutting concern that wraps every bus operation. The first registered middleware is the outermost.
 *
 * `message` is the command or query for `dispatch` and `ask`; for `publish` it is the whole batch of
 * events, so one middleware invocation wraps the entire publish call, not each event.
 *
 * `next` runs the rest of the chain and finally the handler. Call it at most once: a second call
 * rejects, so a middleware can never run the downstream chain twice.
 *
 * `TResult` is what the wrapped operation returns; `unknown` when the operation has no meaningful
 * result, such as event delivery.
 */
export interface IBusMiddleware<TMessage = unknown, TResult = unknown> {
  handle(message: TMessage, next: () => Promise<TResult>): Promise<TResult>;
}