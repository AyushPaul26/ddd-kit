import { describe, expect, it } from 'vitest';

import { PaginatedResult } from '../../domain/querying/paginated-result.js';
import { toPageViewModel } from './page-view-model.js';

describe('toPageViewModel', () => {
  it('describes a middle page', () => {
    expect(toPageViewModel({ items: ['c', 'd'], total: 5, page: 2, pageSize: 2 })).toEqual({
      items: ['c', 'd'],
      total: 5,
      page: 2,
      pageSize: 2,
      totalPages: 3,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it('describes the first and the last page', () => {
    expect(toPageViewModel({ items: ['a'], total: 3, page: 1, pageSize: 1 })).toMatchObject({
      hasPrevious: false,
      hasNext: true,
    });
    expect(toPageViewModel({ items: ['c'], total: 3, page: 3, pageSize: 1 })).toMatchObject({
      hasPrevious: true,
      hasNext: false,
    });
  });

  it('describes an empty result', () => {
    expect(toPageViewModel({ items: [], total: 0, page: 1, pageSize: 0 })).toMatchObject({
      totalPages: 0,
      hasPrevious: false,
      hasNext: false,
    });
  });

  it('reads a PaginatedResult as it arrives over JSON, without its getter', () => {
    const json: unknown = JSON.parse(JSON.stringify(new PaginatedResult([1, 2], 4, 1, 2)));

    expect(toPageViewModel(json as { items: number[]; total: number; page: number; pageSize: number })).toMatchObject({
      items: [1, 2],
      totalPages: 2,
      hasNext: true,
    });
  });
});
