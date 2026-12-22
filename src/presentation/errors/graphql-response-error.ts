import { ProblemDetailsError, toProblemDetailsError, type IProblemIssue } from './problem-details-error.js';

type Body = Readonly<Record<string, unknown>>;

const isBody = (value: unknown): value is Body => typeof value === 'object' && value !== null;

const text = (body: Body, key: string): string | undefined => {
  const value = body[key];
  return typeof value === 'string' ? value : undefined;
};

const isStatus = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 400 && value <= 599;

/** A GraphQL `path` becomes a JSON pointer, the form `issues` already uses: `['order', 'items', 0]` → `#/order/items/0`. */
const pointerOfPath = (path: unknown): string | undefined => {
  if (!Array.isArray(path) || path.length === 0) return undefined;
  if (!path.every((segment: unknown) => typeof segment === 'string' || typeof segment === 'number')) return undefined;
  return `#/${path.map((segment: unknown) => encodeURIComponent(String(segment)).replaceAll('~', '%7E')).join('/')}`;
};

const readIssues = (errors: readonly unknown[]): readonly IProblemIssue[] =>
  errors.flatMap((entry: unknown): IProblemIssue[] => {
    if (!isBody(entry)) return [];
    const detail = text(entry, 'message');
    if (detail === undefined) return [];
    const pointer = pointerOfPath(entry.path);
    return [{ detail, ...(pointer === undefined ? {} : { pointer }) }];
  });

/**
 * Reads the parsed JSON body of a GraphQL error response and maps it to a `ProblemDetailsError`, as
 * REST does (ADR-0020: the front end treats GraphQL errors as REST errors). It works on plain parsed
 * JSON, so any GraphQL client fits and no transport or `graphql` peer is imported.
 *
 * A conforming body is an object with a non-empty `errors` array. The first error is primary: `code`
 * comes from `extensions.code` (the kit code the server wrote) and `detail` from its `message`, which
 * the server already hid from 500 on, so it passes through as-is. `status` comes from
 * `extensions.status` when it is an integer in 400-599, else the response status. `issues` starts with
 * `extensions.errors`, the problems of an invalid request in the form REST sends them; the additional
 * errors follow (their `message` as `detail`, their `path` as a JSON pointer), so the form grouping of
 * `toProblemDetailsError` applies to all of them. `type` and `title` follow the REST
 * defaults, as a GraphQL response carries no problem details document. A body that is not conforming,
 * or a primary error without a string `extensions.code`, becomes `UNKNOWN_ERROR` with the response
 * status, exactly like `toProblemDetailsError` does for a body that is not problem details.
 */
export function toProblemDetailsErrorFromGraphQL(body: unknown, responseStatus: number): ProblemDetailsError {
  const errors = isBody(body) && Array.isArray(body.errors) ? body.errors : undefined;
  const primary = errors !== undefined && errors.length > 0 ? errors[0] : undefined;
  const extensions = isBody(primary) && isBody(primary.extensions) ? primary.extensions : undefined;
  const code = extensions === undefined ? undefined : text(extensions, 'code');
  if (errors === undefined || !isBody(primary) || code === undefined) {
    return toProblemDetailsError(undefined, responseStatus);
  }
  const status = extensions !== undefined && isStatus(extensions.status) ? extensions.status : responseStatus;
  const title = 'Error';
  const requestIssues = toProblemDetailsError({ code, errors: extensions?.errors }, status).issues;
  return new ProblemDetailsError({
    type: 'about:blank',
    title,
    status,
    detail: text(primary, 'message') ?? title,
    code,
    issues: [...requestIssues, ...readIssues(errors.slice(1))],
  });
}