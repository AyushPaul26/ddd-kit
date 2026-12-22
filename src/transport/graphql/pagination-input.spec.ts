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

  describe('with page size options', () => {
    const issuesOf = (...args: Parameters<typeof toPagination>): unknown => {
      let caught: unknown;
      try {
        toPagination(...args);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(InvalidRequestException);
      return (caught as InvalidRequestException).issues;
    };

    it.each([
      { input: {}, expected: { page: 1, pageSize: 25 } },
      { input: { page: null, pageSize: null }, expected: { page: 1, pageSize: 25 } },
      { input: { page: 3 }, expected: { page: 3, pageSize: 25 } },
      { input: { page: 3, pageSize: null }, expected: { page: 3, pageSize: 25 } },
      { input: { pageSize: 5 }, expected: { page: 1, pageSize: 5 } },
    ])('applies the default page size to $input', ({ input, expected }) => {
      expect(toPagination(input, { defaultPageSize: 25 })).toEqual(expected);
    });

    it('does not replace an invalid page size with the default', () => {
      expect(issuesOf({ pageSize: 0 }, { defaultPageSize: 25 })).toEqual([
        { parameter: 'pageSize', detail: '"0" is not a positive integer' },
      ]);
    });

    it('caps the page size', () => {
      expect(toPagination({ pageSize: 100 }, { maxPageSize: 100 })).toEqual({ page: 1, pageSize: 100 });
      expect(issuesOf({ pageSize: 101 }, { maxPageSize: 100 })).toEqual([
        { parameter: 'pageSize', detail: 'must be at most 100' },
      ]);
    });

    it('reports a page size over the maximum along with a wrong page', () => {
      expect(issuesOf({ page: 0, pageSize: 500 }, { maxPageSize: 100 })).toEqual([
        { parameter: 'page', detail: '"0" is not a positive integer' },
        { parameter: 'pageSize', detail: 'must be at most 100' },
      ]);
    });

    it('does not paginate because of a maximum alone', () => {
      expect(toPagination({}, { maxPageSize: 100 })).toBeNull();
    });
  });
});
