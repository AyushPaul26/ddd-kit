import { describe, expect, it } from 'vitest';

import type { IHealthIndicator, IHealthResult } from './health.js';

// A minimal in-spec double, so the port can be exercised without an infrastructure adapter.
class FixedIndicator implements IHealthIndicator {
  constructor(
    readonly name: string,
    private readonly result: IHealthResult,
  ) {}

  async check(): Promise<IHealthResult> {
    return this.result;
  }
}

// Compile-time conformance: any IHealthIndicator can be consumed through the port type alone.
const conformanceIndicator: IHealthIndicator = new FixedIndicator('database', { status: 'healthy' });

describe('IHealthIndicator port', () => {
  it('is consumable through the port type with a locally implemented indicator', () => {
    expect(conformanceIndicator).toBeDefined();
  });

  it('documents the contract: check returns the status and the optional details of one component', async () => {
    const indicator: IHealthIndicator = new FixedIndicator('queue', {
      status: 'unhealthy',
      details: { error: 'connection refused' },
    });

    await expect(indicator.check()).resolves.toEqual({
      status: 'unhealthy',
      details: { error: 'connection refused' },
    });
    expect(indicator.name).toBe('queue');
  });

  it('documents that details are optional', async () => {
    const indicator: IHealthIndicator = new FixedIndicator('cache', { status: 'healthy' });

    await expect(indicator.check()).resolves.toEqual({ status: 'healthy' });
  });
});