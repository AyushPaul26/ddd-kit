/** One problem of an invalid request, as `transport` writes it in the `errors` member. */
export interface IProblemIssue {
  readonly detail: string;
  readonly pointer?: string;
  readonly parameter?: string;
}

/** Code given to a response whose body is not problem details. */
export const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';

type Body = Readonly<Record<string, unknown>>;

const isBody = (value: unknown): value is Body => typeof value === 'object' && value !== null;

const text = (body: Body, key: string): string | undefined => {
  const value = body[key];
  return typeof value === 'string' ? value : undefined;
};

const readIssues = (value: unknown): IProblemIssue[] =>
  (Array.isArray(value) ? value : []).flatMap((entry: unknown): IProblemIssue[] => {
    if (!isBody(entry)) return [];
    const detail = text(entry, 'detail');
    if (detail === undefined) return [];
    const pointer = text(entry, 'pointer');
    const parameter = text(entry, 'parameter');
    return [{ detail, ...(pointer === undefined ? {} : { pointer }), ...(parameter === undefined ? {} : { parameter }) }];
  });

/** `#/items/0/sku` becomes `items.0.sku`; `#` (the whole body) becomes the empty string. */
const fieldOfPointer = (pointer: string): string =>
  pointer
    .replace(/^#/, '')
    .split('/')
    .slice(1)
    .map((token) => decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~'))
    .join('.');

/**
 * An error response from a backend that answers RFC 9457 problem details, as `transport` does.
 * `fieldErrors` groups the problems of an invalid request by field (dotted path, or query parameter
 * name) to show them next to form inputs; `formErrors` holds those about the whole request.
 */
export class ProblemDetailsError extends Error {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance: string | undefined;
  readonly code: string;
  readonly issues: readonly IProblemIssue[];
  readonly fieldErrors: Readonly<Record<string, readonly string[]>>;
  readonly formErrors: readonly string[];

  constructor(problem: {
    type: string;
    title: string;
    status: number;
    detail: string;
    instance?: string | undefined;
    code: string;
    issues?: readonly IProblemIssue[];
  }) {
    super(problem.detail);
    this.name = 'ProblemDetailsError';
    this.type = problem.type;
    this.title = problem.title;
    this.status = problem.status;
    this.detail = problem.detail;
    this.instance = problem.instance;
    this.code = problem.code;
    this.issues = Object.freeze([...(problem.issues ?? [])]);
    const fieldErrors: Record<string, string[]> = {};
    const formErrors: string[] = [];
    for (const issue of this.issues) {
      const field = issue.parameter ?? (issue.pointer === undefined ? '' : fieldOfPointer(issue.pointer));
      if (field === '') formErrors.push(issue.detail);
      else (fieldErrors[field] ??= []).push(issue.detail);
    }
    this.fieldErrors = Object.freeze(fieldErrors);
    this.formErrors = Object.freeze(formErrors);
  }
}

/**
 * Reads the parsed JSON body of an error response. A body with a string `code` is read as problem
 * details; anything else becomes `UNKNOWN_ERROR` with the response status, so callers always get a
 * `ProblemDetailsError`.
 */
export function toProblemDetailsError(body: unknown, responseStatus: number): ProblemDetailsError {
  const code = isBody(body) ? text(body, 'code') : undefined;
  if (!isBody(body) || code === undefined) {
    return new ProblemDetailsError({
      type: 'about:blank',
      title: 'Unexpected response',
      status: responseStatus,
      detail: 'The server answered with an unexpected response.',
      code: UNKNOWN_ERROR_CODE,
    });
  }
  const title = text(body, 'title') ?? 'Error';
  return new ProblemDetailsError({
    type: text(body, 'type') ?? 'about:blank',
    title,
    status: typeof body.status === 'number' ? body.status : responseStatus,
    detail: text(body, 'detail') ?? title,
    instance: text(body, 'instance'),
    code,
    issues: readIssues(body.errors),
  });
}
