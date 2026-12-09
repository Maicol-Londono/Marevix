import type { PrismaClient } from './client.ts';

export class UnsafeDatabaseRoleError extends Error {
  constructor(reason: string) {
    super(`Rol de base de datos no seguro, arranque rechazado: ${reason}`);
    this.name = 'UnsafeDatabaseRoleError';
  }
}

/**
 * Verificacion de arranque (riesgo P4): la aplicacion se niega a iniciar si su rol es superusuario,
 * tiene BYPASSRLS, es duena de tablas, o puede crear objetos / cambiar a otro rol del sistema.
 */
export async function assertSafeRole(prisma: PrismaClient): Promise<{ role: string }> {
  const rows = await prisma.$queryRaw<{ role: string; super: boolean; bypass: boolean; owns: number; createrole: boolean; createdb: boolean }[]>`
    SELECT r.rolname AS role, r.rolsuper AS super, r.rolbypassrls AS bypass,
           r.rolcreaterole AS createrole, r.rolcreatedb AS createdb,
           (SELECT count(*)::int FROM pg_tables t WHERE t.schemaname IN ('public','auth') AND t.tableowner = r.rolname) AS owns
    FROM pg_roles r WHERE r.rolname = current_user`;
  const r = rows[0];
  if (!r) throw new UnsafeDatabaseRoleError('no se pudo leer el rol actual');
  if (r.super) throw new UnsafeDatabaseRoleError(`${r.role} es superusuario`);
  if (r.bypass) throw new UnsafeDatabaseRoleError(`${r.role} tiene BYPASSRLS`);
  if (r.owns > 0) throw new UnsafeDatabaseRoleError(`${r.role} es dueno de ${r.owns} tablas (FORCE RLS lo cubre, pero la app no debe ser dueña)`);
  if (r.createrole || r.createdb) throw new UnsafeDatabaseRoleError(`${r.role} puede crear roles o bases`);
  return { role: r.role };
}
