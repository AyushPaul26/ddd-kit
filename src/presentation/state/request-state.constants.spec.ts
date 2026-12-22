import { describe, expect, expectTypeOf, it } from 'vitest';

import { ProblemDetailsError, toProblemDetailsError } from '../errors/problem-details-error.js';
import { REQUEST_STATE, type RequestState } from './request-state.constants.js';

describe('RequestState', () => {
  it('builds each state', () => {
    const error = toProblemDetailsError(null, 500);

    expect(REQUEST_STATE.idle()).toEqual({ status: 'idle' });
    expect(REQUEST_STATE.loading()).toEqual({ status: 'loading' });
    expect(REQUEST_STATE.success([1, 2])).toEqual({ status: 'success', data: [1, 2] });
    expect(REQUEST_STATE.failure(error)).toEqual({ status: 'error', error });
  });

  it('narrows on status', () => {
    const state = REQUEST_STATE.success('done') as RequestState<string>;

    if (state.status === 'success') expectTypeOf(state.data).toEqualTypeOf<string>();
    if (state.status === 'error') expectTypeOf(state.error).toEqualTypeOf<ProblemDetailsError>();
    expect(state.status).toBe('success');
  });

  it('freezes each state', () => {
    expect(Object.isFrozen(REQUEST_STATE.success({ a: 1 }))).toBe(true);
  });
});
