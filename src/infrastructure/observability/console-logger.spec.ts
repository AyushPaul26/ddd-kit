import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ILogger } from '../../application/observability/logger.js';
import { ConsoleLogger } from './console-logger.js';

// Compile-time conformance: the console logger implements its port.
const conformanceLogger: ILogger = new ConsoleLogger();

describe('ConsoleLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('implements the ILogger port', () => {
    expect(conformanceLogger).toBeDefined();
  });

  it('writes an info entry to console.log as level, message and the fields as JSON', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    new ConsoleLogger().log('info', 'PlaceOrder success', { correlationId: 'corr-1', outcome: 'success' });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(['info PlaceOrder success {"correlationId":"corr-1","outcome":"success"}']);
  });

  it('writes a warn entry to console.warn only', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    new ConsoleLogger().log('warn', 'retrying', { attempt: 2 });

    expect(log).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]).toEqual(['warn retrying {"attempt":2}']);
  });

  it('writes an error entry to console.error only', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    new ConsoleLogger().log('error', 'PlaceOrder error', { correlationId: 'corr-1' });

    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]).toEqual(['error PlaceOrder error {"correlationId":"corr-1"}']);
  });

  it('writes the message alone when there are no fields', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});

    new ConsoleLogger().log('info', 'plain message');

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(['info plain message']);
  });

  it('writes the message alone when the fields are an empty object', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});

    new ConsoleLogger().log('info', 'plain message', {});

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(['info plain message']);
  });
});