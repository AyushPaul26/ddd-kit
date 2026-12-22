import type { ProblemDetailsError } from '../errors/problem-details-error.js';

/**
 * The state of one request, for any UI framework: nothing asked yet, waiting, answered, or failed.
 * Narrow on `status` to read `data` or `error`.
 */
export type RequestState<TData, TError = ProblemDetailsError> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly data: TData }
  | { readonly status: 'error'; readonly error: TError };

/** Builds frozen request states. */
export const REQUEST_STATE = {
  idle: (): RequestState<never, never> => Object.freeze({ status: 'idle' }),
  loading: (): RequestState<never, never> => Object.freeze({ status: 'loading' }),
  success: <TData>(data: TData): RequestState<TData, never> => Object.freeze({ status: 'success', data }),
  failure: <TError = ProblemDetailsError>(error: TError): RequestState<never, TError> =>
    Object.freeze({ status: 'error', error }),
} as const;
