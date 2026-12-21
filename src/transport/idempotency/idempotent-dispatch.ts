import type { IInbox } from '../../application/messages/inbox.js';

/** The header the client sends to make a command safe to repeat ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md)). */
const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

/** What happened when the request went through: the command ran and gave `result`, or a repeated key dropped it. */
export type IdempotentDispatchResult<T> =
  | { readonly dispatched: true; readonly result: T }
  | { readonly dispatched: false };

/** Request headers as a plain record; frameworks may give a header name as a string or a list of strings. */
export type RequestHeaders = Readonly<Record<string, string | readonly string[] | undefined>>;

/**
 * Runs `dispatch` unless the request already arrived with a processed `Idempotency-Key`
 * ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md), issue #45): the inbox
 * ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)) remembers the key like any other
 * processed id, so a repeated request does not repeat the command. The header lookup is case-insensitive,
 * and a missing or empty key dispatches normally. The key is marked processed only once `dispatch`
 * resolves, so a failing command leaves the key unmarked and the retry runs it again — the same
 * at-least-once semantics and sequential-delivery assumption as the duplicate-dropping event-bus
 * middleware.
 */
export async function dispatchIdempotently<T>(
  headers: RequestHeaders,
  inbox: IInbox,
  dispatch: () => Promise<T>,
): Promise<IdempotentDispatchResult<T>> {
  const key = readIdempotencyKey(headers);
  if (key !== undefined && (await inbox.isProcessed(key))) return { dispatched: false };

  const result = await dispatch();
  if (key !== undefined) await inbox.markProcessed(key);
  return { dispatched: true, result };
}

function readIdempotencyKey(headers: RequestHeaders): string | undefined {
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() !== IDEMPOTENCY_KEY_HEADER) continue;
    const key = (Array.isArray(value) ? value[0] : value)?.trim();
    if (key !== undefined && key !== '') return key;
  }
  return undefined;
}