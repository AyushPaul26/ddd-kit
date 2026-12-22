import { describe, expect, it } from 'vitest';

import type { IExecutionContext } from '../../application/execution-context/execution-context.js';
import type { IPrincipal } from './principal.js';
import { toAuthContext } from './principal.js';

const PRINCIPAL: IPrincipal = { userId: 'user-1', tenantId: 'tenant-1' };

describe('toAuthContext', () => {
  it('fills the user and tenant of the execution context', () => {
    const context: IExecutionContext = {
      correlationId: 'corr-1',
      causationId: null,
      ...toAuthContext(PRINCIPAL),
    };
    expect(context.userId).toBe('user-1');
    expect(context.tenantId).toBe('tenant-1');
  });

  it('keeps the tenant null when the principal is not scoped to one', () => {
    const context = toAuthContext({ userId: 'user-1', tenantId: null });
    expect(context.userId).toBe('user-1');
    expect(context.tenantId).toBeNull();
  });

  it('pins the exact shape to userId and tenantId, dropping the rest of the principal', () => {
    const principal = { ...PRINCIPAL, roles: ['admin'], email: 'admin@example.com' };
    expect(toAuthContext(principal)).toStrictEqual({ userId: 'user-1', tenantId: 'tenant-1' });
  });

  it('reads the principal without mutating it', () => {
    const before = structuredClone(PRINCIPAL);
    toAuthContext(PRINCIPAL);
    expect(PRINCIPAL).toEqual(before);
  });
});