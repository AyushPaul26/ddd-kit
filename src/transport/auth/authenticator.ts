import type { IPrincipal } from './principal.js';

/**
 * Port that turns an inbound token into a principal ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43): it answers who the request runs as, and the principal fills the user and tenant of
 * the execution context. The concrete token format (JWT or another) stays in the application,
 * which plugs the implementation; the kit never parses tokens.
 */
export interface IAuthenticator {
  /**
   * Resolves `token` to the principal it carries. Rejects with `UnauthenticatedException` when the
   * token is empty, malformed, invalid or expired, so the transport answers 401 and the message is
   * never handled. Any other rejection is an operational failure, such as an unreachable key source,
   * and answers 500 unless its code is registered with another status.
   *
   * A request without a token never reaches this method: the caller that reads the token throws
   * `UnauthenticatedException` itself, or runs the request as anonymous if the operation allows it.
   */
  authenticate(token: string): Promise<IPrincipal>;
}