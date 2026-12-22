import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { DomainException } from '../../domain/value-objects/domain.exception.js';
import type { ErrorStatusRegistry } from '../errors/error-status-registry.js';
import { INTERNAL_ERROR_CODE } from '../errors/internal-error-code.constants.js';

const HIDDEN_DETAIL = 'An unexpected error occurred.';

/**
 * Maps anything thrown by a tool to a tool result with `isError: true`, the MCP counterpart of
 * `toProblemDetails`. The text content is the JSON of `{ code, status, message }`: the code is the kit
 * exception `code` and the status comes from the `ErrorStatusRegistry`. Below 500 the exception message
 * is kept; from 500 on the message is generic so internals do not leak. Anything that is not a kit
 * exception is a 500 with code `INTERNAL_ERROR`. Nothing else of the error reaches the client.
 */
export function toMcpErrorResult(error: unknown, registry: ErrorStatusRegistry): CallToolResult {
  const known = error instanceof DomainException || error instanceof ApplicationException;
  const code = known ? error.code : INTERNAL_ERROR_CODE;
  const status = known ? registry.statusOf(code) : 500;
  const message = known && status < 500 ? error.message : HIDDEN_DETAIL;
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ code, status, message }) }] };
}
