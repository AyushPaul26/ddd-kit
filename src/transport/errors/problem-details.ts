import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { DomainException } from '../../domain/value-objects/domain.exception.js';
import type { ErrorStatusRegistry } from './error-status-registry.js';
import { InvalidRequestException, type IRequestIssue } from './invalid-request.exception.js';

export const PROBLEM_JSON_MEDIA_TYPE = 'application/problem+json';

/** Code of anything thrown that is not a `DomainException` or an `ApplicationException`. */
export const INTERNAL_ERROR_CODE = 'INTERNAL_ERROR';

const HIDDEN_DETAIL = 'An unexpected error occurred.';

const STATUS_TITLES: Readonly<Record<number, string>> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  410: 'Gone',
  412: 'Precondition Failed',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

/** An RFC 9457 problem details body, with the exception `code` and, for invalid requests, `errors`. */
export interface IProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
  readonly code: string;
  readonly errors?: readonly IRequestIssue[];
}

export interface IToProblemDetailsOptions {
  registry: ErrorStatusRegistry;
  /** URI of the occurrence, usually the request path. */
  instance?: string;
  /** Builds the `type` URI from the code. Without it, `type` is `about:blank` and `title` is the status phrase. */
  typeFor?: (code: string) => string;
}

/**
 * Describes anything thrown as RFC 9457 problem details. The status comes from the registry. Below 500
 * the exception message is the `detail`; from 500 on, the detail is generic so internals do not leak.
 * Anything that is not a kit exception is a 500 with code `INTERNAL_ERROR`.
 */
export function toProblemDetails(error: unknown, options: IToProblemDetailsOptions): IProblemDetails {
  const known = error instanceof DomainException || error instanceof ApplicationException;
  const code = known ? error.code : INTERNAL_ERROR_CODE;
  const status = known ? options.registry.statusOf(code) : 500;
  return {
    type: options.typeFor?.(code) ?? 'about:blank',
    title: STATUS_TITLES[status] ?? `HTTP ${status}`,
    status,
    detail: known && status < 500 ? error.message : HIDDEN_DETAIL,
    ...(options.instance === undefined ? {} : { instance: options.instance }),
    code,
    ...(error instanceof InvalidRequestException ? { errors: error.issues } : {}),
  };
}
