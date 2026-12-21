import { describe, expect, it } from 'vitest';

import type { IHealthIndicator, IHealthResult } from './health.js';
import { HealthAggregator } from './health-aggregator.js';

class FixedIndicator implements IHealthIndicator {
  checkCount = 0;

  constructor(
    readonly name: string,
    private readonly result: IHealthResult | Error,
  ) {}

  async check(): Promise<IHealthResult> {
    this.checkCount += 1;
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
}

describe('HealthAggregator', () => {
  it('combines all-healthy indicators into an overall healthy report, keeping every result and its details', async () => {
    const aggregator = new HealthAggregator([
      new FixedIndicator('database', { status: 'healthy', details: { latencyMs: 3 } }),
      new FixedIndicator('queue', { status: 'healthy' }),
    ]);

    await expect(aggregator.check()).resolves.toEqual({
      status: 'healthy',
      indicators: {
        database: { status: 'healthy', details: { latencyMs: 3 } },
        queue: { status: 'healthy' },
      },
    });
  });

  it('reports an overall unhealthy status when any indicator is unhealthy, preserving every result', async () => {
    const aggregator = new HealthAggregator([
      new FixedIndicator('database', { status: 'healthy' }),
      new FixedIndicator('queue', { status: 'unhealthy', details: { error: 'connection refused' } }),
    ]);

    const report = await aggregator.check();

    expect(report.status).toBe('unhealthy');
    expect(report.indicators).toEqual({
      database: { status: 'healthy' },
      queue: { status: 'unhealthy', details: { error: 'connection refused' } },
    });
  });

  it('runs every indicator even when one fails, and reports the failing one as unhealthy with its error in the details', async () => {
    const healthy = new FixedIndicator('database', { status: 'healthy' });
    const failing = new FixedIndicator('queue', new Error('connection refused'));
    const aggregator = new HealthAggregator([failing, healthy]);

    const report = await aggregator.check();

    expect(failing.checkCount).toBe(1);
    expect(healthy.checkCount).toBe(1);
    expect(report.status).toBe('unhealthy');
    expect(report.indicators).toEqual({
      queue: { status: 'unhealthy', details: { error: 'connection refused' } },
      database: { status: 'healthy' },
    });
  });

  it('reports an empty set of indicators as healthy', async () => {
    const aggregator = new HealthAggregator([]);

    await expect(aggregator.check()).resolves.toEqual({ status: 'healthy', indicators: {} });
  });
});