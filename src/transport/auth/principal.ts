import type { IExecutionContext } from '../../application/execution-context/execution-context.js';

/**
 * The identity resolved from an inbound token ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43): who the request runs as. The authenticator port produces it from the token, and it
 * fills the user and tenant of the execution context. The concrete token format stays in the
 * application; the kit never parses tokens.
 */
export interface IPrincipal {
  /** Id of the authenticated user; fills `userId` of the execution context. */
  readonly userId: string;
  /** Id of the tenant the request runs for, or null when it is not scoped to one; fills `tenantId`. */
  readonly tenantId: string | null;
}

/** The user and tenant fields a principal fills on the execution context. */
export type IAuthContext = Pick<IExecutionContext, 'userId' | 'tenantId'>;

/**
 * Maps a principal ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43) to the user and tenant fields of the execution context, so the transport can fill
 * them without knowing the token format. The principal is read, never mutated.
 */
export function toAuthContext(principal: IPrincipal): IAuthContext {
  return { userId: principal.userId, tenantId: principal.tenantId };
}