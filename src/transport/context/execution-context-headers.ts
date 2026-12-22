import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';
import type { RequestHeaders } from '../idempotency/idempotent-dispatch.js';

/** The client header that names the correlation id, when the client sets one ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const CORRELATION_ID_HEADER = 'x-correlation-id';

/**
 * The allowed form of a client `x-correlation-id` (issue #129): at most 128 characters after
 * trimming, each one an ASCII letter, a digit, or one of `. _ : / + = @ -`, so UUIDs, ULIDs,
 * base64/base64url and ids such as `Root=1-67891233-abcdef012345678912345678` pass. A value over
 * the maximum or holding any other character — a space, a line break, a comma — counts as missing:
 * it is never truncated or sanitized, and the fallback applies.
 */
const CORRELATION_ID_VALUE = /^[A-Za-z0-9._:/+=@-]{1,128}$/;

/** The W3C traceparent header, whose trace-id is the fallback correlation id ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const TRACEPARENT_HEADER = 'traceparent';

/** A W3C `traceparent`: `version-traceId-spanId-flags`, lowercase hex, version `00`, trace-id and parent-id not all zero. */
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;

/**
 * The execution context of the request plus the correlation id to set on the response: the same
 * object, whose `correlationId` is exactly the `responseCorrelationId`, so the framework can hand
 * the context to the buses and read the response header from the same result (issue #44).
 */
export interface IRequestContext extends IExecutionContext {
  /** The correlation id to echo on the response header; always equals `correlationId`. */
  readonly responseCorrelationId: string;
}

/**
 * Builds the execution context of an inbound request from its headers, framework-free
 * ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md), issue #44): the
 * correlation id is the `x-correlation-id` header when present and within the allowed form (at
 * most 128 characters of ASCII letters, digits, or `. _ : / + = @ -`; anything else counts as
 * missing, issue #129), else the trace-id of a valid W3C `traceparent`, else a fresh
 * `generateUuidV7()` (the same fallback as the bus context resolution). An absent or malformed
 * `traceparent` degrades like the rest of the transport layer and never throws; the lookup is
 * case-insensitive, list values take their first entry, and empty values count as missing.
 * `userId` and `tenantId` stay null here; `IAuthenticator` (the auth port of ADR-0020) resolves
 * the principal, `toAuthContext` takes both ids from it, and both can stay null. `causationId`
 * stays null because the request is not caused by another message; the bus fills it with the id
 * of the message that caused a dispatch.
 */
export function executionContextFromHeaders(headers: RequestHeaders): IRequestContext {
  const correlationId =
    readHeader(headers, CORRELATION_ID_HEADER, CORRELATION_ID_VALUE) ?? readTraceId(headers) ?? generateUuidV7();
  return {
    correlationId,
    causationId: null,
    userId: null,
    tenantId: null,
    responseCorrelationId: correlationId,
  };
}

function readHeader(headers: RequestHeaders, name: string, pattern?: RegExp): string | undefined {
  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() !== name) continue;
    const header = (Array.isArray(value) ? value[0] : value)?.trim();
    if (header === undefined || header === '') continue;
    if (pattern !== undefined && !pattern.test(header)) continue;
    return header;
  }
  return undefined;
}

function readTraceId(headers: RequestHeaders): string | undefined {
  const traceparent = readHeader(headers, TRACEPARENT_HEADER);
  if (traceparent === undefined) return undefined;
  const match = TRACEPARENT.exec(traceparent);
  if (match === null || /^0+$/.test(match[1] ?? '') || /^0+$/.test(match[2] ?? '')) return undefined;
  return match[1];
}