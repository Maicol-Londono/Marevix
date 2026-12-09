// Prepara el servidor PostgreSQL LOCAL: roles de nivel servidor y base de datos.
// Se ejecuta con el usuario administrador local (PG_ADMIN_*). Idempotente.
// Nunca se conecta a un host que no sea localhost.
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { connectionConfig, loadLocalEnv, need, ROLE_NAMES, type MarevixRole } from '../src/env.ts';

const ROLES: MarevixRole[] = ['owner', 'app', 'platform', 'auth'];

async function withAdmin<T>(database: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client(connectionConfig('admin', database));
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

const lit = (s: string) => `'${s.replaceAll("'", "''")}'`;

export async function ensureRoles(): Promise<void> {
  await withAdmin('postgres', async (c) => {
    for (const r of ROLES) {
      const name = ROLE_NAMES[r];
      const pw = lit(need(`MAREVIX_${r.toUpperCase()}_PASSWORD`));
      const exists = (await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [name])).rowCount;
      const attrs = 'LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT';
      await c.query(`${exists ? 'ALTER' : 'CREATE'} ROLE ${name} ${attrs} PASSWORD ${pw}`);
    }
  });
}

/** Crea (si no existe) una base propiedad de marevix_owner, cerrada a PUBLIC. */
export async function ensureDatabase(name: string): Promise<boolean> {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`Nombre de base invalido: ${name}`);
  const created = await withAdmin('postgres', async (c) => {
    const exists = (await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount;
    if (!exists) await c.query(`CREATE DATABASE ${name} OWNER ${ROLE_NAMES.owner} ENCODING 'UTF8' TEMPLATE template0`);
    return !exists;
  });
  await withAdmin(name, async (c) => {
    await c.query(`REVOKE ALL ON DATABASE ${name} FROM PUBLIC`);
    for (const r of ROLES) await c.query(`GRANT CONNECT ON DATABASE ${name} TO ${ROLE_NAMES[r]}`);
    await c.query(`ALTER SCHEMA public OWNER TO ${ROLE_NAMES.owner}`);
  });
  return created;
}

export async function dropDatabase(name: string): Promise<void> {
  if (!/^marevix_test_[a-z0-9_]+$/.test(name)) throw new Error('Solo se pueden eliminar bases marevix_test_*');
  await withAdmin('postgres', (c) => c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadLocalEnv();
  await ensureRoles();
  const db = need('MAREVIX_DB_NAME');
  const created = await ensureDatabase(db);
  console.log(`roles listos; base ${db} ${created ? 'creada' : 'ya existia'} (propietario ${ROLE_NAMES.owner})`);
}
