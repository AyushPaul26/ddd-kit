import { describe, expect, it } from 'vitest';
import { withClientHeaders } from './client-headers.js';

/** The shape of a generated correlation id: a UUID v7, like the transport's fallback. */
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('withClientHeaders', () => {
  it('adds a generated correlation id and no idempotency key when none is given', () => {
    const result = withClientHeaders();

    expect(result['x-correlation-id']).toMatch(UUID_V7);
    expect(result).not.toHaveProperty('Idempotency-Key');
  });

  it('uses the caller-supplied correlation id, trimming it and treating an empty one as missing', () => {
    expect(withClientHeaders({}, { correlationId: 'corr-1' })['x-correlation-id']).toBe('corr-1');
    expect(withClientHeaders({}, { correlationId: '  corr-1  ' })['x-correlation-id']).toBe('corr-1');
    expect(withClientHeaders({}, { correlationId: '   ' })['x-correlation-id']).toMatch(UUID_V7);
  });

  it('adds the Idempotency-Key only when a key is supplied', () => {
    expect(withClientHeaders({}, { idempotencyKey: 'key-1' })['Idempotency-Key']).toBe('key-1');
    expect(withClientHeaders({}, { correlationId: 'corr-1' })).not.toHaveProperty('Idempotency-Key');
  });

  it('keeps the given headers, replacing any casing of the two client headers instead of duplicating them', () => {
    const headers = { 'X-Correlation-Id': 'old', 'Idempotency-Key': 'old-key', 'content-type': 'application/json' };

    const result = withClientHeaders(headers, { correlationId: 'corr-1', idempotencyKey: 'key-1' });

    expect(result).toEqual({
      'content-type': 'application/json',
      'x-correlation-id': 'corr-1',
      'Idempotency-Key': 'key-1',
    });
    expect(headers).toEqual({ 'X-Correlation-Id': 'old', 'Idempotency-Key': 'old-key', 'content-type': 'application/json' });
  });
});