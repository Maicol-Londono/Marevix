// BOOTSTRAP EXPLICITO Y ACOTADO del primer superadministrador (y de su baja).
// Corre SOLO a mano, con el usuario administrador LOCAL de PostgreSQL (PG_ADMIN_*), que ya existe para crear roles y bases.
// Ni la aplicacion ni marevix_platform ni marevix_app ni marevix_owner pueden dar de alta superadmins (0003): no hay bypass permanente.
// Solo se admite una base en localhost (connectionConfig). Cada accion deja una fila en audit_logs (accion de plataforma, client_id NULL).
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { connectionConfig, loadLocalEnv, need } from '../src/env.ts';

/** Catalogo minimo de roles del sistema (los roles de cliente se usan al crear membresias). Idempotente. */
export const SYSTEM_ROLES = [
  { key: 'superadmin', name: 'Superadministrador', scope: 'PLATFORM' },
  { key: 'client_admin', name: 'Administrador de empresa', scope: 'CLIENT' },
  { key: 'editor', name: 'Editor', scope: 'CLIENT' },
  { key: 'approver', name: 'Aprobador', scope: 'CLIENT' },
  { key: 'viewer', name: 'Lector', scope: 'CLIENT' },
] as const;

export async function ensureSystemRoles(c: pg.Client): Promise<void> {
  for (const r of SYSTEM_ROLES) {
    await c.query(
      `INSERT INTO roles(key, name, scope, is_system) VALUES ($1, $2, $3::role_scope, true) ON CONFLICT (key) DO NOTHING`,
      [r.key, r.name, r.scope]);
  }
}

async function withAdmin<T>(database: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client(connectionConfig('admin', database));
  await c.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    await c.end();
  }
}

async function userByEmail(c: pg.Client, email: string): Promise<{ id: string; status: string }> {
  const r = await c.query('SELECT id, status FROM auth.users WHERE lower(email) = lower($1)', [email]);
  if (!r.rows[0]) throw new Error(`No existe un usuario con el correo ${email}. El usuario se crea primero (invitacion o acceso de desarrollo).`);
  return r.rows[0] as { id: string; status: string };
}

export async function grantSuperadmin(database: string, email: string): Promise<{ userId: string; created: boolean }> {
  return withAdmin(database, async (c) => {
    await ensureSystemRoles(c);
    const u = await userByEmail(c, email);
    if (u.status !== 'ACTIVE') throw new Error('La cuenta del usuario no esta ACTIVE; no se le puede asignar superadministrador.');
    const ins = await c.query(
      `INSERT INTO platform_assignments(user_id, role_id)
       SELECT $1::uuid, id FROM roles WHERE key = 'superadmin' AND scope = 'PLATFORM'
       ON CONFLICT (user_id) DO NOTHING`, [u.id]);
    if (ins.rowCount) {
      await c.query(
        `INSERT INTO audit_logs(client_id, actor_user_id, action, entity_type, entity_id, metadata)
         VALUES (NULL, NULL, 'platform.superadmin_granted', 'platform_assignment', $1::uuid, $2::jsonb)`,
        [u.id, JSON.stringify({ via: 'packages/db/scripts/superadmin.ts' })]);
    }
    return { userId: u.id, created: (ins.rowCount ?? 0) > 0 };
  });
}

/** Revocar sin desactivar la cuenta global: borra la fila de asignacion (solo el operador puede hacerlo). */
export async function revokeSuperadmin(database: string, email: string): Promise<{ userId: string; removed: boolean }> {
  return withAdmin(database, async (c) => {
    const u = await userByEmail(c, email);
    const del = await c.query('DELETE FROM platform_assignments WHERE user_id = $1::uuid', [u.id]);
    if (del.rowCount) {
      await c.query(
        `INSERT INTO audit_logs(client_id, actor_user_id, action, entity_type, entity_id, metadata)
         VALUES (NULL, NULL, 'platform.superadmin_revoked', 'platform_assignment', $1::uuid, $2::jsonb)`,
        [u.id, JSON.stringify({ via: 'packages/db/scripts/superadmin.ts' })]);
    }
    return { userId: u.id, removed: (del.rowCount ?? 0) > 0 };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadLocalEnv();
  const [action, email] = process.argv.slice(2);
  if (!email || (action !== 'grant' && action !== 'revoke')) {
    console.error('Uso: npm run db:superadmin -- grant|revoke <correo>');
    process.exit(2);
  }
  const db = need('MAREVIX_DB_NAME');
  if (action === 'grant') {
    const r = await grantSuperadmin(db, email);
    console.log(r.created ? `Superadministrador asignado a ${email} (${r.userId}).` : `${email} ya era superadministrador.`);
  } else {
    const r = await revokeSuperadmin(db, email);
    console.log(r.removed ? `Asignacion de superadministrador retirada a ${email}.` : `${email} no tenia asignacion.`);
  }
}
