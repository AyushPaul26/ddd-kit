import { describe, expect, it } from 'vitest';

import { DomainEvent, generateEventMetadata } from '../../domain/events/domain-event.js';
import { generateIntegrationEvent, type IntegrationEvent } from './integration-event.js';
import type { IDomainEventTranslator } from './domain-event-translator.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

class SampleDomainEvent extends DomainEvent {
  static readonly EVENT_NAME = 'SAMPLE_EVENT';

  constructor() {
    super(
      generateEventMetadata({
        occurredAt: OCCURRED_AT,
        aggregateId: 'aggregate-1',
        aggregateType: 'SampleAggregate',
        aggregateVersion: 1,
      }),
    );
  }
}

class SampleTranslator implements IDomainEventTranslator {
  readonly received: DomainEvent[] = [];

  constructor(private readonly outputs: readonly IntegrationEvent[]) {}

  async translate(event: DomainEvent): Promise<readonly IntegrationEvent[]> {
    this.received.push(event);
    return this.outputs;
  }
}

const integrationEvent = (name: string): IntegrationEvent =>
  generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: {} });

// `IDomainEventTranslator` is an interface: these tests document the port's shape for
// implementers (zero, one or many integration events in contract order, and error
// propagation) and exercise no production code beyond the test doubles above.
describe('IDomainEventTranslator', () => {
  it('translates one domain event into zero integration events', async () => {
    const translator = new SampleTranslator([]);

    await expect(translator.translate(new SampleDomainEvent())).resolves.toEqual([]);
    expect(translator.received).toHaveLength(1);
  });

  it('translates one domain event into one integration event', async () => {
    const translator = new SampleTranslator([integrationEvent('order.submitted')]);

    await expect(translator.translate(new SampleDomainEvent())).resolves.toHaveLength(1);
  });

  it('translates one domain event into many integration events, in order', async () => {
    const outputs = [integrationEvent('order.submitted'), integrationEvent('order.validated'), integrationEvent('order.paid')];
    const translator = new SampleTranslator(outputs);

    await expect(translator.translate(new SampleDomainEvent())).resolves.toEqual(outputs);
  });

  it('propagates a rejection of translate through the awaited promise, with the same error', async () => {
    const rejection = new Error('translator failed');
    const translator: IDomainEventTranslator = {
      translate: async (): Promise<readonly IntegrationEvent[]> => {
        throw rejection;
      },
    };

    await expect(translator.translate(new SampleDomainEvent())).rejects.toBe(rejection);
  });
});