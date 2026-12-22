import { GraphQLError } from 'graphql';
import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { DomainException } from '../../domain/value-objects/domain.exception.js';
import type { ErrorStatusRegistry } from '../errors/error-status-registry.js';
import { InvalidRequestException } from '../errors/invalid-request.exception.js';
import { INTERNAL_ERROR_CODE } from '../errors/internal-error-code.constants.js';

const HIDDEN_DETAIL = 'An unexpected error occurred.';

/**
 * Maps anything thrown to a `GraphQLError`, the GraphQL counterpart of `toProblemDetails`: the code is
 * the kit exception `code`, and the status comes from the `ErrorStatusRegistry`, so exceptions never
 * know about GraphQL. Below 500 the exception message is kept; from 500 on the message is generic so
 * internals do not leak. Anything that is not a kit exception is a 500 with code `INTERNAL_ERROR`.
 * Every error it maps carries the extensions `{ code, status }`: the kit code and its registry status. Below
 * 500 an `InvalidRequestException` adds its `issues` as `errors`, the member `toProblemDetails` uses.
 *
 * graphql-js wraps what a resolver throws, so a `GraphQLError` is mapped by the error it wraps, keeping
 * its path and locations. One that wraps no other kind of error was raised by graphql-js or already
 * mapped, and is returned as it is.
 *
 * The mapped error keeps what it was mapped from as `cause`, for server-side logging. Like a native `cause`
 * it is not enumerable, so it is not serialized to the client. `originalError` is left `undefined`: GraphQL
 * Yoga and Envelop mask errors that have a foreign one, also below 500.
 */
export function toGraphQLError(error: unknown, registry: ErrorStatusRegistry): GraphQLError {
  const cause = unwrap(error);
  if (error instanceof GraphQLError && cause instanceof GraphQLError) return error;
  const known = cause instanceof DomainException || cause instanceof ApplicationException;
  const code = known ? cause.code : INTERNAL_ERROR_CODE;
  const status = known ? registry.statusOf(code) : 500;
  const message = known && status < 500 ? cause.message : HIDDEN_DETAIL;
  const errors = cause instanceof InvalidRequestException && status < 500 ? { errors: cause.issues } : {};
  // The option types of graphql 16 accept null but not undefined.
  const { nodes = null, source = null, positions = null, path = null } = error instanceof GraphQLError ? error : {};
  const mapped = new GraphQLError(message, { nodes, source, positions, path, extensions: { code, status, ...errors } });
  // Set afterwards: graphql 16 has no `cause` option, and graphql 17 also copies it to `originalError`.
  return Object.defineProperty(mapped, 'cause', { value: cause, writable: true, configurable: true });
}

/** The innermost error: graphql-js may wrap a `GraphQLError` in another one. */
function unwrap(error: unknown): unknown {
  return error instanceof GraphQLError && error.originalError ? unwrap(error.originalError) : error;
}
