/**
 * Port that checks a permission per tenant ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43): the same user may hold different permissions per tenant. A null `tenantId` checks
 * only the permissions the user holds outside any tenant, never "any tenant": a permission held
 * only inside some tenant resolves false. The permission model stays in the application, which
 * plugs the implementation; the kit only defines the contract.
 */
export interface IAuthorizer {
  /**
   * Whether `userId` holds `permission` for `tenantId`. Resolves false when the permission is
   * not held. A null `tenantId` checks only the permissions the user holds outside any tenant,
   * never "any tenant": a permission held only inside some tenant resolves false, so a caller
   * that loses the tenant is denied it.
   */
  can(userId: string, tenantId: string | null, permission: string): Promise<boolean>;
}