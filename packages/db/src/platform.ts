// ENTRADA PRIVILEGIADA (@marevix/db/platform). Solo para la capa de servicio de plataforma (superadministrador).
// La aplicacion web ordinaria NO debe importar este modulo: la prueba estatica tests/no_raw_client.test.ts lo hace cumplir.
import type { PrismaClient } from './client.ts';
import { createPrisma, type ClientOptions } from './client.ts';
import { assertSafeRole } from './guard.ts';
import { runInContext, uuid, type Tx } from './tenant.ts';

export interface PlatformContext {
  readonly userId: string;
}

export class NotPlatformAdminError extends Error {
  constructor() {
    super('El usuario no tiene una asignacion vigente de superadministrador de plataforma.');
    this.name = 'NotPlatformAdminError';
  }
}

/**
 * "Vigente" = fila en platform_assignments con rol de plataforma `superadmin` y cuenta global ACTIVE.
 * (platform_assignments no tiene estado propio; desactivar la cuenta global revoca el acceso.)
 * Se comprueba DENTRO de la misma transaccion, antes de ejecutar nada del llamador.
 */
async function assertPlatformAdmin(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ ok: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM platform_assignments pa
        JOIN roles r ON r.id = pa.role_id AND r.scope = 'PLATFORM' AND r.key = 'superadmin'
        JOIN auth.users u ON u.id = pa.user_id AND u.status = 'ACTIVE'
       WHERE pa.user_id = ${userId}::uuid) AS ok`;
  if (!rows[0]?.ok) throw new NotPlatformAdminError();
}

/** Transaccion de plataforma: sin empresa activa, rol de BD marevix_platform y superadmin verificado. */
export function withPlatform<T>(prisma: PrismaClient, ctx: PlatformContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const userId = uuid(ctx.userId, 'userId');
  return runInContext(prisma, '', userId, fn, (tx) => assertPlatformAdmin(tx, userId));
}

export interface PlatformDb {
  withPlatform<T>(ctx: PlatformContext, fn: (tx: Tx) => Promise<T>): Promise<T>;
  assertSafe(): Promise<{ role: string }>;
  close(): Promise<void>;
}

/** Conexion con marevix_platform. Requiere MAREVIX_PLATFORM_PASSWORD, que el proceso web ordinario no debe tener. */
export function createPlatformDb(opts: ClientOptions): PlatformDb {
  const prisma = createPrisma('platform', opts);
  return {
    withPlatform: (ctx, fn) => withPlatform(prisma, ctx, fn),
    assertSafe: () => assertSafeRole(prisma),
    close: () => prisma.$disconnect(),
  };
}
