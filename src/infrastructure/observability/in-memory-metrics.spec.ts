import { describe, expect, it } from 'vitest';

import type { IMetrics } from '../../application/observability/metrics.js';
import { InMemoryMetrics } from './in-memory-metrics.js';

// Compile-time conformance: the in-memory adapter implements its port.
const conformanceMetrics: IMetrics = new InMemoryMetrics();

describe('InMemoryMetrics', () => {
  it('implements the IMetrics port', () => {
    expect(conformanceMetrics).toBeDefined();
  });

  it('accumulates increments of the same name and tags into one counter', () => {
    const metrics = new InMemoryMetrics();

    metrics.increment('bus.message', { outcome: 'success' });
    metrics.increment('bus.message', { outcome: 'success' });
    metrics.increment('bus.message', { outcome: 'error' });

    expect(metrics.counters()).toEqual([
      { name: 'bus.message', tags: { outcome: 'success' }, count: 2 },
      { name: 'bus.message', tags: { outcome: 'error' }, count: 1 },
    ]);
  });

  it('records increments without tags under empty tags', () => {
    const metrics = new InMemoryMetrics();

    metrics.increment('bus.message');

    expect(metrics.counters()).toEqual([{ name: 'bus.message', tags: {}, count: 1 }]);
  });

  it('treats tags with the same entries in a different order as the same counter', () => {
    const metrics = new InMemoryMetrics();

    metrics.increment('x', { a: '1', b: '2' });
    metrics.increment('x', { b: '2', a: '1' });

    expect(metrics.counters()).toEqual([{ name: 'x', tags: { a: '1', b: '2' }, count: 2 }]);
  });

  it('records observations per name and tags, keeping them in record order', () => {
    const metrics = new InMemoryMetrics();
    const tags = { message: 'PlaceOrder' };

    metrics.observe('bus.message.duration', 250, tags);
    metrics.observe('bus.message.duration', 100, tags);
    metrics.observe('bus.message.duration', 500, { message: 'CountOrders' });

    expect(metrics.observations()).toEqual([
      { name: 'bus.message.duration', value: 250, tags },
      { name: 'bus.message.duration', value: 100, tags },
      { name: 'bus.message.duration', value: 500, tags: { message: 'CountOrders' } },
    ]);
  });

  it('keeps earlier counter and observation snapshots unchanged when later records arrive', () => {
    const metrics = new InMemoryMetrics();
    metrics.increment('bus.message', { outcome: 'success' });
    const countersBefore = metrics.counters();
    const observationsBefore = metrics.observations();

    metrics.increment('bus.message', { outcome: 'success' });
    metrics.observe('bus.message.duration', 10);

    expect(countersBefore).toEqual([{ name: 'bus.message', tags: { outcome: 'success' }, count: 1 }]);
    expect(observationsBefore).toEqual([]);
  });
});