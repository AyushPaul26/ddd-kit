import { describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import type { IClock } from '../../application/clock/clock.js';
import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import { runWithMessage } from '../../application/execution-context/execution-context-store.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import type { ILogger, LogLevel } from '../../application/observability/logger.js';
import type { IMetrics, MetricTags } from '../../application/observability/metrics.js';
import { Query } from '../../application/queries/query.js';
import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { InMemoryCommandBus } from '../buses/in-memory-command-bus.js';
import { InMemoryEventBus } from '../buses/in-memory-event-bus.js';
import { InMemoryQueryBus } from '../buses/in-memory-query-bus.js';
import { ObservabilityBusMiddleware } from './observability-bus-middleware.js';

class PlaceOrder extends Command<string> {
  constructor(readonly sku: string) {
    super();
  }
}

class CountOrders extends Query<number> {}

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

class OrderPlaced extends DomainEvent {
  static readonly EVENT_NAME = 'ORDER_PLACED';

  constructor(readonly sku: string) {
    super(
      generateEventMetadata({
        occurredAt: OCCURRED_AT,
        aggregateId: 'order-1',
        aggregateType: 'Order',
        aggregateVersion: 1,
      }),
    );
  }
}

const CONTEXT: IExecutionContext = {
  correlationId: 'corr-1',
  causationId: null,
  userId: 'user-1',
  tenantId: 'tenant-1',
};

class AdvanceableClock implements IClock {
  private current: number;

  constructor(start: Date) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceBy(milliseconds: number): void {
    this.current += milliseconds;
  }
}

/** Logger double that records every entry the middleware logs. */
class RecordingLogger implements ILogger {
  readonly entries: { readonly level: LogLevel; readonly message: string; readonly fields?: Readonly<Record<string, unknown>> }[] = [];

  log(level: LogLevel, message: string, fields?: Readonly<Record<string, unknown>>): void {
    this.entries.push(fields === undefined ? { level, message } : { level, message, fields });
  }
}

/** Metrics double that records every increment and observation the middleware records. */
class RecordingMetrics implements IMetrics {
  readonly increments: { readonly name: string; readonly tags: MetricTags }[] = [];
  readonly observations: { readonly name: string; readonly value: number; readonly tags: MetricTags }[] = [];

  increment(name: string, tags: MetricTags = {}): void {
    this.increments.push({ name, tags });
  }

  observe(name: string, value: number, tags: MetricTags = {}): void {
    this.observations.push({ name, value, tags });
  }
}

const START = new Date('2026-01-01T00:00:00Z');

// Compile-time conformance: the middleware implements the bus middleware contract with the default
// generics, so the command, query and event buses all accept it through `use`.
const conformanceMiddleware: IBusMiddleware = new ObservabilityBusMiddleware(
  new RecordingLogger(),
  new RecordingMetrics(),
  new AdvanceableClock(START),
);

describe('ObservabilityBusMiddleware', () => {
  it('implements the IBusMiddleware contract', () => {
    expect(conformanceMiddleware).toBeDefined();
  });

  it('records the command name, correlationId, success outcome and duration through both ports', async () => {
    const clock = new AdvanceableClock(START);
    const logger = new RecordingLogger();
    const metrics = new RecordingMetrics();
    const bus = new InMemoryCommandBus();
    bus.use(new ObservabilityBusMiddleware(logger, metrics, clock));
    bus.register(PlaceOrder, {
      execute: async () => {
        clock.advanceBy(250);
        return 'order-for-book';
      },
    });

    const result = await bus.dispatch(new PlaceOrder('book'), CONTEXT);

    expect(result).toBe('order-for-book');
    expect(logger.entries).toEqual([
      {
        level: 'info',
        message: 'PlaceOrder success',
        fields: {
          message: 'PlaceOrder',
          correlationId: 'corr-1',
          outcome: 'success',
          durationMilliseconds: 250,
        },
      },
    ]);
    expect(metrics.increments).toEqual([{ name: 'bus.message', tags: { message: 'PlaceOrder', outcome: 'success' } }]);
    expect(metrics.observations).toEqual([
      { name: 'bus.message.duration', value: 250, tags: { message: 'PlaceOrder', outcome: 'success' } },
    ]);
  });

  it('records the error outcome and the duration, and propagates the handler failure unchanged', async () => {
    const clock = new AdvanceableClock(START);
    const logger = new RecordingLogger();
    const metrics = new RecordingMetrics();
    const bus = new InMemoryCommandBus();
    bus.use(new ObservabilityBusMiddleware(logger, metrics, clock));
    const failure = new Error('out of stock');
    bus.register(PlaceOrder, {
      execute: async () => {
        clock.advanceBy(100);
        throw failure;
      },
    });

    await expect(bus.dispatch(new PlaceOrder('book'), CONTEXT)).rejects.toBe(failure);

    expect(logger.entries).toEqual([
      {
        level: 'error',
        message: 'PlaceOrder error',
        fields: {
          message: 'PlaceOrder',
          correlationId: 'corr-1',
          outcome: 'error',
          durationMilliseconds: 100,
        },
      },
    ]);
    expect(metrics.increments).toEqual([{ name: 'bus.message', tags: { message: 'PlaceOrder', outcome: 'error' } }]);
    expect(metrics.observations).toEqual([
      { name: 'bus.message.duration', value: 100, tags: { message: 'PlaceOrder', outcome: 'error' } },
    ]);
  });

  it('reads the correlationId from an explicit context on a query ask and returns the handler result', async () => {
    const clock = new AdvanceableClock(START);
    const logger = new RecordingLogger();
    const metrics = new RecordingMetrics();
    const bus = new InMemoryQueryBus();
    bus.use(new ObservabilityBusMiddleware(logger, metrics, clock));
    bus.register(CountOrders, {
      execute: async () => {
        clock.advanceBy(40);
        return 3;
      },
    });

    const result = await bus.ask(new CountOrders(), CONTEXT);

    expect(result).toBe(3);
    expect(logger.entries).toHaveLength(1);
    expect(logger.entries[0]).toMatchObject({
      level: 'info',
      message: 'CountOrders success',
      fields: { message: 'CountOrders', correlationId: 'corr-1', outcome: 'success', durationMilliseconds: 40 },
    });
  });

  it('reads the correlationId the bus derived from the ambient handled message when no context is given', async () => {
    const clock = new AdvanceableClock(START);
    const logger = new RecordingLogger();
    const bus = new InMemoryCommandBus();
    bus.use(new ObservabilityBusMiddleware(logger, new RecordingMetrics(), clock));
    bus.register(PlaceOrder, { execute: async () => 'ok' });
    const ambient: IExecutionContext = {
      correlationId: 'corr-ambient',
      causationId: 'cause-1',
      userId: null,
      tenantId: null,
    };

    await runWithMessage({ context: ambient, messageId: 'msg-1' }, () => bus.dispatch(new PlaceOrder('book')));

    expect(logger.entries[0]?.fields).toMatchObject({ correlationId: 'corr-ambient' });
  });

  it('records a fresh generated correlationId when nothing is being handled and no context is given', async () => {
    const logger = new RecordingLogger();
    const bus = new InMemoryCommandBus();
    bus.use(new ObservabilityBusMiddleware(logger, new RecordingMetrics(), new AdvanceableClock(START)));
    bus.register(PlaceOrder, { execute: async () => 'ok' });

    await bus.dispatch(new PlaceOrder('book'));

    const correlationId = logger.entries[0]?.fields?.['correlationId'];
    expect(typeof correlationId).toBe('string');
    expect(correlationId).not.toHaveLength(0);
  });

  it('records a published event batch through the event bus, naming it by the events EVENT_NAME', async () => {
    const logger = new RecordingLogger();
    const bus = new InMemoryEventBus();
    bus.use(new ObservabilityBusMiddleware(logger, new RecordingMetrics(), new AdvanceableClock(START)));
    bus.subscribe(OrderPlaced, { handle: async () => {} });

    await runWithMessage({ context: CONTEXT, messageId: 'msg-1' }, () => bus.publish([new OrderPlaced('book')]));

    expect(logger.entries).toHaveLength(1);
    expect(logger.entries[0]).toMatchObject({
      level: 'info',
      message: 'ORDER_PLACED success',
      fields: { message: 'ORDER_PLACED', correlationId: 'corr-1', outcome: 'success' },
    });
  });

  it('records a null correlationId when the event bus publishes outside any handled message', async () => {
    const logger = new RecordingLogger();
    const bus = new InMemoryEventBus();
    bus.use(new ObservabilityBusMiddleware(logger, new RecordingMetrics(), new AdvanceableClock(START)));

    await bus.publish([new OrderPlaced('book')]);

    expect(logger.entries[0]?.fields).toMatchObject({ correlationId: null, outcome: 'success' });
  });
});