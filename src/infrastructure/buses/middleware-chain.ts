import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';

/**
 * Runs `invoke` through the middlewares in registration order: the first registered wraps the outermost call.
 * Each middleware receives a `next` that may be called at most once; a second call rejects, so a buggy
 * middleware can never run the downstream chain (and a non-idempotent handler) twice.
 */
export async function runWithMiddlewares<TMessage, TResult>(
  middlewares: readonly IBusMiddleware<TMessage, TResult>[],
  message: TMessage,
  invoke: () => Promise<TResult>,
): Promise<TResult> {
  let next = invoke;
  for (const middleware of [...middlewares].reverse()) {
    const inner = next;
    next = () => {
      let called = false;
      const once = (): Promise<TResult> => {
        if (called) throw new Error('A middleware called next() more than once');
        called = true;
        return inner();
      };
      return middleware.handle(message, once);
    };
  }
  return next();
}