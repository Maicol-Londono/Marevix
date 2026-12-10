import { createPrisma, type ClientOptions } from './client.ts';
import { assertSafeRole } from './guard.ts';
import { withTenant, type TenantContext, type Tx } from './tenant.ts';

/**
 * Acceso ordinario a datos. NO expone el cliente Prisma: la unica forma de consultar es withTenant,
 * que abre una transaccion con empresa y usuario fijados para RLS.
 */
export interface AppDb {
  withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Verificacion de arranque (P4): rechaza roles con privilegios. */
  assertSafe(): Promise<{ role: string }>;
  close(): Promise<void>;
}

export function createAppDb(opts: ClientOptions): AppDb {
  const prisma = createPrisma('app', opts);
  return {
    withTenant: (ctx, fn) => withTenant(prisma, ctx, fn),
    assertSafe: () => assertSafeRole(prisma),
    close: () => prisma.$disconnect(),
  };
}
