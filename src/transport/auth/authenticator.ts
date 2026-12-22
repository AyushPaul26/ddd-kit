import type { IPrincipal } from './principal.js';

/**
 * Port that turns an inbound token into a principal ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43): it answers who the request runs as, and the principal fills the user and tenant of
 * the execution context. The concrete token format (JWT or another) stays in the application,
 * which plugs the implementation; the kit never parses tokens.
 */
export interface IAuthenticator {
  /**
   * Resolves `token` to the principal it carries. Rejects when the token is missing, invalid or
   * expired, so the transport answers 401 and the message is never handled.
   */
  authenticate(token: string): Promise<IPrincipal>;
}