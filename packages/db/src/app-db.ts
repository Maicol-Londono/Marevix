import { createPrisma, type ClientOptions } from './client.ts';
import { assertSafeRole } from './guard.ts';
import { withTenant, withUser, type TenantContext, type Tx, type UserContext } from './tenant.ts';

/**
 * Acceso ordinario a datos. NO expone el cliente Prisma: la unica forma de consultar es withTenant,
 * que abre una transaccion con empresa y usuario fijados para RLS.
 */
export interface AppDb {
  withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Resolver las empresas del usuario (sin empresa activa; no da acceso a contenido). */
  withUser<T>(ctx: UserContext, fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Verificacion de arranque (P4): rechaza roles con privilegios. */
  assertSafe(): Promise<{ role: string }>;
  close(): Promise<void>;
}

export function createAppDb(opts: ClientOptions): AppDb {
  const prisma = createPrisma('app', opts);
  return {
    withTenant: (ctx, fn) => withTenant(prisma, ctx, fn),
    withUser: (ctx, fn) => withUser(prisma, ctx, fn),
    assertSafe: () => assertSafeRole(prisma),
    close: () => prisma.$disconnect(),
  };
}
