/**
 * Port that checks a permission per tenant ([ADR-0020](../../../docs/decisions/0020-transport-and-presentation-edges.md),
 * issue #43): the same user may hold different permissions per tenant, so the check always names
 * the tenant. The permission model stays in the application, which plugs the implementation;
 * the kit only defines the contract.
 */
export interface IAuthorizer {
  /**
   * Whether `userId` holds `permission` for `tenantId`. Resolves false when the permission is
   * not held; a null `tenantId` means the operation is not scoped to a tenant and the
   * implementation decides what it requires.
   */
  can(userId: string, tenantId: string | null, permission: string): Promise<boolean>;
}