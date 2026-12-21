import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import { currentHandledMessage } from '../../application/execution-context/execution-context-store.js';
import { generateUuidV7 } from '../../domain/value-objects/uuid/generate-uuid-v7.js';

/**
 * Resolves the effective context of a dispatch or an ask: the explicit context when one is given,
 * used as it is; otherwise the ambient handled message's correlation, user and tenant with
 * `causationId` = the id of that message; otherwise a fresh context (fresh `correlationId`, the
 * remaining fields null) when no message is being handled.
 */
export function resolveContext(explicit: IExecutionContext | undefined): IExecutionContext {
  if (explicit !== undefined) return explicit;
  const handled = currentHandledMessage();
  if (handled !== undefined) {
    return {
      correlationId: handled.context.correlationId,
      causationId: handled.messageId,
      userId: handled.context.userId,
      tenantId: handled.context.tenantId,
    };
  }
  return { correlationId: generateUuidV7(), causationId: null, userId: null, tenantId: null };
}