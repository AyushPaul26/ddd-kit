import { describe, expect, it } from 'vitest';

import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { toPagination } from './pagination-input.js';

describe('toPagination', () => {
  it('returns null when the query gives no pagination arguments', () => {
    expect(toPagination({})).toBeNull();
  });

  it('defaults page 1 when only pageSize is given', () => {
    expect(toPagination({ pageSize: 10 })).toEqual({ page: 1, pageSize: 10 });
  });

  it('passes page and pageSize through', () => {
    expect(toPagination({ page: 2, pageSize: 5 })).toEqual({ page: 2, pageSize: 5 });
  });

  it('rejects page without pageSize', () => {
    let caught: unknown;
    try {
      toPagination({ page: 2 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    const exception = caught as InvalidRequestException;
    expect(exception.message).toBe('The request is not valid: 1 problem');
    expect(exception.issues).toEqual([{ parameter: 'pageSize', detail: 'required with page' }]);
  });

  it.each([0, -3, 1.5])('rejects page %s as not a positive integer', (page) => {
    let caught: unknown;
    try {
      toPagination({ page, pageSize: 10 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'page', detail: `"${page}" is not a positive integer` },
    ]);
  });

  it.each([0, -3, 1.5])('rejects pageSize %s as not a positive integer', (pageSize) => {
    let caught: unknown;
    try {
      toPagination({ pageSize });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    expect((caught as InvalidRequestException).issues).toEqual([
      { parameter: 'pageSize', detail: `"${pageSize}" is not a positive integer` },
    ]);
  });

  it('collects every wrong argument in one exception', () => {
    let caught: unknown;
    try {
      toPagination({ page: 0, pageSize: -1 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    const exception = caught as InvalidRequestException;
    expect(exception.message).toBe('The request is not valid: 2 problems');
    expect(exception.issues).toEqual([
      { parameter: 'page', detail: '"0" is not a positive integer' },
      { parameter: 'pageSize', detail: '"-1" is not a positive integer' },
    ]);
  });

  it('treats explicit null arguments as not given', () => {
    expect(toPagination({ page: null, pageSize: null })).toBeNull();
    expect(toPagination({ pageSize: null })).toBeNull();
  });

  it('defaults page 1 when page is null and only pageSize is given', () => {
    expect(toPagination({ page: null, pageSize: 10 })).toEqual({ page: 1, pageSize: 10 });
  });

  it('rejects a null pageSize when page is given', () => {
    let caught: unknown;
    try {
      toPagination({ page: 2, pageSize: null });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(InvalidRequestException);
    const exception = caught as InvalidRequestException;
    expect(exception.message).toBe('The request is not valid: 1 problem');
    expect(exception.issues).toEqual([{ parameter: 'pageSize', detail: 'required with page' }]);
  });
});