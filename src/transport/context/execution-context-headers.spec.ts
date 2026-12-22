import { describe, expect, it } from 'vitest';
import { executionContextFromHeaders } from './execution-context-headers.js';

/** A valid W3C traceparent (the trace-id of the spec example), for the fallback tests. */
const VALID_TRACEPARENT = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('executionContextFromHeaders', () => {
  it('builds the execution context from the x-correlation-id header (S1)', () => {
    const result = executionContextFromHeaders({ 'x-correlation-id': 'corr-1' });

    expect(result).toEqual({
      correlationId: 'corr-1',
      causationId: null,
      userId: null,
      tenantId: null,
      responseCorrelationId: 'corr-1',
    });
  });

  it('looks the headers up case-insensitively, whatever casing they arrive in (S1)', () => {
    expect(executionContextFromHeaders({ 'X-Correlation-Id': 'corr-1' }).correlationId).toBe('corr-1');
    expect(executionContextFromHeaders({ 'x-correlation-id': 'corr-1' }).correlationId).toBe('corr-1');
    expect(executionContextFromHeaders({ TRACEPARENT: VALID_TRACEPARENT }).correlationId).toBe(
      '4bf92f3577b34da6a3ce929d0e0e4736',
    );
  });

  it('takes the first value when a header arrives as a list (S1)', () => {
    const result = executionContextFromHeaders({ 'x-correlation-id': ['corr-first', 'corr-second'] });

    expect(result.correlationId).toBe('corr-first');
  });

  it('trims the header values, treating an empty one as missing (S1)', () => {
    expect(executionContextFromHeaders({ 'x-correlation-id': '  corr-1  ' }).correlationId).toBe('corr-1');
    expect(executionContextFromHeaders({ 'x-correlation-id': '   ' }).correlationId).toMatch(UUID_V7);
    expect(executionContextFromHeaders({ 'x-correlation-id': '', traceparent: VALID_TRACEPARENT }).correlationId).toBe(
      '4bf92f3577b34da6a3ce929d0e0e4736',
    );
  });

  it('prefers x-correlation-id over a valid traceparent (S1)', () => {
    const result = executionContextFromHeaders({
      'x-correlation-id': 'corr-1',
      traceparent: VALID_TRACEPARENT,
    });

    expect(result.correlationId).toBe('corr-1');
  });

  it('falls back to the trace-id of a valid traceparent when there is no x-correlation-id (S1)', () => {
    const result = executionContextFromHeaders({ traceparent: VALID_TRACEPARENT });

    expect(result.correlationId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
  });

  it('degrades to a fresh UUID v7 when the traceparent is malformed, whatever the malformation (S1)', () => {
    const malformed = [
      { name: 'too short', value: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b' },
      { name: 'too long', value: `${VALID_TRACEPARENT}-00` },
      { name: 'bad hex', value: '00-4bf92f3577b34da6a3ce929d0e0e473z-00f067aa0ba902b7-01' },
      { name: 'uppercase hex', value: '00-4BF92F3577B34DA6A3CE929D0E0E4736-00F067AA0BA902B7-01' },
      { name: 'all-zero trace-id', value: '00-00000000000000000000000000000000-00f067aa0ba902b7-01' },
      { name: 'all-zero parent-id', value: '00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01' },
      { name: 'version not 00', value: '01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' },
      { name: 'missing fields', value: '00-4bf92f3577b34da6a3ce929d0e0e4736' },
    ];

    for (const { name, value } of malformed) {
      const result = executionContextFromHeaders({ traceparent: value });
      expect(result.correlationId, name).toMatch(UUID_V7);
    }
  });

  it('generates a fresh UUID v7 when neither header is present (S1)', () => {
    const first = executionContextFromHeaders({});
    const second = executionContextFromHeaders({ 'content-type': 'application/json' });

    expect(first.correlationId).toMatch(UUID_V7);
    expect(first.correlationId).not.toBe(second.correlationId);
    expect(first).toEqual({
      correlationId: first.correlationId,
      causationId: null,
      userId: null,
      tenantId: null,
      responseCorrelationId: first.correlationId,
    });
  });

  it('returns a correlation id equal to the context one, from any source (S2)', () => {
    const fromHeader = executionContextFromHeaders({ 'x-correlation-id': 'corr-1' });
    const fromTraceparent = executionContextFromHeaders({ traceparent: VALID_TRACEPARENT });
    const fromNone = executionContextFromHeaders({});

    expect(fromHeader.responseCorrelationId).toBe(fromHeader.correlationId);
    expect(fromTraceparent.responseCorrelationId).toBe(fromTraceparent.correlationId);
    expect(fromNone.responseCorrelationId).toBe(fromNone.correlationId);
    expect(fromHeader.responseCorrelationId).toBe('corr-1');
    expect(fromTraceparent.responseCorrelationId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
  });

  it('accepts a correlation id of at most 128 letters, digits, or . _ : / + = @ - (S1)', () => {
    const max = 'a'.repeat(128);
    const accepted = executionContextFromHeaders({ 'x-correlation-id': max });
    expect(accepted.correlationId).toBe(max);
    expect(accepted.responseCorrelationId).toBe(max);

    for (const character of ['.', '_', ':', '/', '+', '=', '@', '-']) {
      const value = `Corr_1${character}2`;
      expect(executionContextFromHeaders({ 'x-correlation-id': value }).correlationId, character).toBe(value);
    }

    const externalId = 'Root=1-67891233-abcdef012345678912345678';
    expect(executionContextFromHeaders({ 'x-correlation-id': externalId }).correlationId).toBe(externalId);
  });

  it('counts a correlation id over 128 characters as missing, trimmed before measuring (S1)', () => {
    const tooLong = executionContextFromHeaders({ 'x-correlation-id': 'a'.repeat(129) });
    expect(tooLong.correlationId).toMatch(UUID_V7);
    expect(tooLong.responseCorrelationId).toBe(tooLong.correlationId);

    const echoed = executionContextFromHeaders({ 'x-correlation-id': 'a'.repeat(12000) });
    expect(echoed.correlationId).toMatch(UUID_V7);
    expect(echoed.responseCorrelationId).toMatch(UUID_V7);

    const tooLongWithTraceparent = executionContextFromHeaders({
      'x-correlation-id': 'a'.repeat(129),
      traceparent: VALID_TRACEPARENT,
    });
    expect(tooLongWithTraceparent.correlationId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');

    const max = 'a'.repeat(128);
    expect(executionContextFromHeaders({ 'x-correlation-id': `  ${max} \t` }).correlationId).toBe(max);
    expect(executionContextFromHeaders({ 'x-correlation-id': `  ${'a'.repeat(129)}  ` }).correlationId).toMatch(UUID_V7);
    expect(executionContextFromHeaders({ 'x-correlation-id': 'corr-1\n' }).correlationId).toBe('corr-1');
  });

  it('counts a correlation id holding a character outside the allowed set as missing (S1)', () => {
    const malformed = [
      { name: 'inner space', value: 'corr 1' },
      { name: 'carriage return', value: 'corr\r1' },
      { name: 'line feed', value: 'corr\n1' },
      { name: 'tab', value: 'corr\t1' },
      { name: 'header injection', value: 'a b\r\nx: 1' },
      { name: 'non-ASCII', value: 'corr-1-é' },
      { name: 'comma list', value: 'corr-1,corr-2' },
    ];

    for (const { name, value } of malformed) {
      const withTraceparent = executionContextFromHeaders({ 'x-correlation-id': value, traceparent: VALID_TRACEPARENT });
      expect(withTraceparent.correlationId, name).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
      expect(withTraceparent.responseCorrelationId, name).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    }

    const injected = executionContextFromHeaders({ 'x-correlation-id': 'a b\r\nx: 1' });
    expect(injected.correlationId).toMatch(UUID_V7);
    expect(injected.responseCorrelationId).toMatch(UUID_V7);
  });

  it('skips an invalid correlation id like an empty one across lists and repeated headers (S1)', () => {
    const fromList = executionContextFromHeaders({
      'x-correlation-id': ['corr 1', 'corr-2'],
      traceparent: VALID_TRACEPARENT,
    });
    expect(fromList.correlationId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');

    const repeated = executionContextFromHeaders({ 'x-correlation-id': 'corr 1', 'X-Correlation-Id': 'corr-2' });
    expect(repeated.correlationId).toBe('corr-2');
  });
});