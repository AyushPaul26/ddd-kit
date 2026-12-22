import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';
import type { RequestHeaders } from '../idempotency/idempotent-dispatch.js';

/** The client header that names the correlation id, when the client sets one ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const CORRELATION_ID_HEADER = 'x-correlation-id';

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
 * correlation id is the `x-correlation-id` header when present, else the trace-id of a valid W3C
 * `traceparent`, else a fresh `generateUuidV7()` (the same fallback as the bus context
 * resolution). An absent or malformed `traceparent` degrades like the rest of the transport layer
 * and never throws; the lookup is case-insensitive, list values take their first entry, and empty
 * values count as missing. The remaining fields stay null until the auth ports of ADR-0020 exist.
 */
export function executionContextFromHeaders(headers: RequestHeaders): IRequestContext {
  const correlationId =
    readHeader(headers, CORRELATION_ID_HEADER) ?? readTraceId(headers) ?? generateUuidV7();
  return {
    correlationId,
    causationId: null,
    userId: null,
    tenantId: null,
    responseCorrelationId: correlationId,
  };
}

function readHeader(headers: RequestHeaders, name: string): string | undefined {
  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() !== name) continue;
    const header = (Array.isArray(value) ? value[0] : value)?.trim();
    if (header !== undefined && header !== '') return header;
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