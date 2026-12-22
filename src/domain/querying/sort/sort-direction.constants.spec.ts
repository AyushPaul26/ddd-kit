import { describe, expect, expectTypeOf, it } from 'vitest';

import type { ISort } from './sort.js';
import { SORT_DIRECTION, type SortDirection } from './sort-direction.constants.js';

describe('SortDirection', () => {
  it('lists the allowed directions at runtime', () => {
    expect(SORT_DIRECTION).toEqual(['asc', 'desc']);
  });

  it('derives the type from the runtime list', () => {
    expectTypeOf<SortDirection>().toEqualTypeOf<'asc' | 'desc'>();
    expectTypeOf<ISort['direction']>().toEqualTypeOf<SortDirection>();
  });
});
