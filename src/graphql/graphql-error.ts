import { GraphQLError } from 'graphql';
import { ApplicationException } from '../application/exceptions/application.exception.js';
import { DomainException } from '../domain/value-objects/domain.exception.js';
import type { ErrorStatusRegistry } from '../transport/errors/error-status-registry.js';
import { INTERNAL_ERROR_CODE } from '../transport/errors/internal-error-code.constants.js';

const HIDDEN_DETAIL = 'An unexpected error occurred.';

/**
 * Maps anything thrown to a `GraphQLError`, the GraphQL counterpart of `toProblemDetails`: the code is
 * the kit exception `code`, and the status comes from the `ErrorStatusRegistry`, so exceptions never
 * know about GraphQL. Below 500 the exception message is kept; from 500 on the message is generic so
 * internals do not leak. Anything that is not a kit exception is a 500 with code `INTERNAL_ERROR`.
 * Every error carries the extensions `{ code, status }`: the kit code and its registry status.
 */
export function toGraphQLError(error: unknown, registry: ErrorStatusRegistry): GraphQLError {
  const known = error instanceof DomainException || error instanceof ApplicationException;
  const code = known ? error.code : INTERNAL_ERROR_CODE;
  const status = known ? registry.statusOf(code) : 500;
  const message = known && status < 500 ? error.message : HIDDEN_DETAIL;
  return new GraphQLError(message, { extensions: { code, status } });
}