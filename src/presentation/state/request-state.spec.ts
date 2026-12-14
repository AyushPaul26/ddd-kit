import { describe, expect, expectTypeOf, it } from 'vitest';

import { ProblemDetailsError, toProblemDetailsError } from '../errors/problem-details-error.js';
import { RequestState } from './request-state.js';

describe('RequestState', () => {
  it('builds each state', () => {
    const error = toProblemDetailsError(null, 500);

    expect(RequestState.idle()).toEqual({ status: 'idle' });
    expect(RequestState.loading()).toEqual({ status: 'loading' });
    expect(RequestState.success([1, 2])).toEqual({ status: 'success', data: [1, 2] });
    expect(RequestState.failure(error)).toEqual({ status: 'error', error });
  });

  it('narrows on status', () => {
    const state = RequestState.success('done') as RequestState<string>;

    if (state.status === 'success') expectTypeOf(state.data).toEqualTypeOf<string>();
    if (state.status === 'error') expectTypeOf(state.error).toEqualTypeOf<ProblemDetailsError>();
    expect(state.status).toBe('success');
  });

  it('freezes each state', () => {
    expect(Object.isFrozen(RequestState.success({ a: 1 }))).toBe(true);
  });
});
