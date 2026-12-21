import type { IClock } from '../../application/clock/clock.js';
import { currentHandledMessage } from '../../application/execution-context/execution-context-store.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import type { ILogger } from '../../application/observability/logger.js';
import type { IMetrics } from '../../application/observability/metrics.js';

/**
 * The name a message is recorded under: the `EVENT_NAME` a class declares, otherwise the class
 * name. An event batch (what `publish` hands to the middleware) is named by its events, joined in
 * order, because one invocation wraps the whole publish call.
 */
function nameOf(entry: unknown): string {
  if (entry === null || typeof entry !== 'object') return 'unknown';
  const ctor = (entry as { constructor?: { name?: string; EVENT_NAME?: unknown } }).constructor;
  if (ctor === undefined) return 'unknown';
  if (typeof ctor.EVENT_NAME === 'string') return ctor.EVENT_NAME;
  return typeof ctor.name === 'string' && ctor.name.length > 0 ? ctor.name : 'unknown';
}

function messageName(message: unknown): string {
  return Array.isArray(message) ? message.map(nameOf).join(',') : nameOf(message);
}

/**
 * Records every bus operation through the observability ports
 * ([ADR-0018](../../../docs/decisions/0018-observability-goes-through-logger-and-metrics-ports.md)):
 * one log entry and one counter increment plus one duration observation per `dispatch`, `ask` and
 * `publish`, each carrying the message name, the `correlationId` of the execution context the bus
 * carries ([ADR-0014](../../../docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md),
 * read through `currentHandledMessage()`, null when no message is being handled), the outcome and
 * the duration in milliseconds from the injected {@link IClock}, so time-dependent behavior stays
 * deterministic in tests. A failing handler propagates its error unchanged after being recorded,
 * so no failure is swallowed. Register it like any bus middleware, on the command, query and event
 * buses alike: `bus.use(new ObservabilityBusMiddleware(logger, metrics, clock))`.
 */
export class ObservabilityBusMiddleware implements IBusMiddleware {
  constructor(
    private readonly logger: ILogger,
    private readonly metrics: IMetrics,
    private readonly clock: IClock,
  ) {}

  async handle(message: unknown, next: () => Promise<unknown>): Promise<unknown> {
    const name = messageName(message);
    const correlationId = currentHandledMessage()?.context.correlationId ?? null;
    const startedAt = this.clock.now().getTime();
    let outcome: 'success' | 'error' = 'success';
    try {
      return await next();
    } catch (error) {
      outcome = 'error';
      throw error;
    } finally {
      const durationMilliseconds = this.clock.now().getTime() - startedAt;
      const tags = { message: name, outcome };
      this.metrics.increment('bus.message', tags);
      this.metrics.observe('bus.message.duration', durationMilliseconds, tags);
      this.logger.log(outcome === 'error' ? 'error' : 'info', `${name} ${outcome}`, {
        message: name,
        correlationId,
        outcome,
        durationMilliseconds,
      });
    }
  }
}