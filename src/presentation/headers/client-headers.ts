import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';

/** The header that names the correlation id of an outbound request ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const CORRELATION_ID_HEADER = 'x-correlation-id';

/** The header that makes a command safe to repeat on the server ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/** What the caller can give the helper: a correlation id and, for mutating commands, an idempotency key. */
export interface IClientHeadersOptions {
  /** The correlation id of the request; a fresh UUID v7 is generated when absent or empty. */
  readonly correlationId?: string;
  /** The key the server matches against the inbox; only sent when given. */
  readonly idempotencyKey?: string;
}

/**
 * Adds the client headers `x-correlation-id` and `Idempotency-Key` to the front end's request
 * headers ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md), issue #49):
 * the correlation id is the given one when present and non-empty, else a fresh `generateUuidV7()`;
 * the idempotency key is sent only when given, since a mutating command needs a stable key the
 * server can match against its inbox ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)) and a fresh one per
 * request would defeat it. Any existing casing of the two headers is replaced, never duplicated,
 * and the given headers are left untouched.
 */
export function withClientHeaders(
  headers: Readonly<Record<string, string>> = {},
  options: IClientHeadersOptions = {},
): Record<string, string> {
  const result = withoutHeader(headers, CORRELATION_ID_HEADER);
  result[CORRELATION_ID_HEADER] = nonEmpty(options.correlationId) ?? generateUuidV7();
  const idempotencyKey = nonEmpty(options.idempotencyKey);
  if (idempotencyKey !== undefined) {
    delete result[IDEMPOTENCY_KEY_HEADER];
    result[IDEMPOTENCY_KEY_HEADER] = idempotencyKey;
  }
  return result;
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

function withoutHeader(
  headers: Readonly<Record<string, string>>,
  name: string,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() === name.toLowerCase()) continue;
    result[headerName] = value;
  }
  return result;
}