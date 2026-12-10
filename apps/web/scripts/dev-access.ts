// ACCESO DE DESARROLLO (no es una funcion de produccion). Crea, solo en una base LOCAL, una empresa, un usuario con contrasena y
// su membresia client_admin, para poder iniciar sesion y revisar la interfaz mientras no exista el flujo de invitaciones (etapa 4).
// Corre con el administrador local de PostgreSQL (PG_ADMIN_*), a mano, fuera del proceso web. La contrasena se pide sin eco o se toma de
// MAREVIX_DEV_PASSWORD; nunca se imprime. Opcional: --superadmin asigna ademas el rol de plataforma (mecanismo de packages/db/scripts/superadmin.ts).
import pg from 'pg';
import { parseArgs } from 'node:util';
import { hashPassword } from 'better-auth/crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureSystemRoles, grantSuperadmin } from '../../../packages/db/scripts/superadmin.ts';

const need = (n: string): string => { const v = process.env[n]; if (!v) throw new Error(`Falta la variable ${n} en .env.local de la raiz.`); return v; };

/** Conexion del administrador local. Rechaza cualquier host que no sea localhost. */
function adminConfig(database: string) {
  const host = need('PGHOST');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`Host ${host} rechazado: solo base local.`);
  return { host, port: Number(need('PGPORT')), database, user: need('PG_ADMIN_USER'), password: need('PG_ADMIN_PASSWORD') };
}

async function askHidden(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) throw new Error('No hay terminal interactiva: defina MAREVIX_DEV_PASSWORD o ejecute desde una terminal.');
  process.stdout.write(prompt);
  return new Promise((resolve) => {
    let buf = '';
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off('data', onData); process.stdout.write('\n'); resolve(buf); return; }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') buf = buf.slice(0, -1); else buf += ch;
      }
    };
    process.stdin.on('data', onData);
  });
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('El acceso de desarrollo no se ejecuta con NODE_ENV=production.');
  const rootEnv = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env.local');
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const { values } = parseArgs({ options: {
    email: { type: 'string' }, name: { type: 'string' }, 'company-slug': { type: 'string' }, 'company-name': { type: 'string' }, 'legal-name': { type: 'string' }, superadmin: { type: 'boolean', default: false },
  } });
  const email = values.email, name = values.name, slug = values['company-slug'], companyName = values['company-name'];
  if (!email || !name || !slug || !companyName) throw new Error('Uso: npm run dev:access -w @marevix/web -- --email <correo> --name "<nombre>" --company-slug <slug> --company-name "<empresa>" [--legal-name "<razon social>"] [--superadmin]');
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) throw new Error('company-slug: solo minusculas, numeros y guiones.');
  const password = process.env.MAREVIX_DEV_PASSWORD ?? await askHidden('Contraseña para el usuario (mínimo 12 caracteres, no se muestra): ');
  if (password.length < 12) throw new Error('La contraseña debe tener al menos 12 caracteres.');

  const db = need('MAREVIX_DB_NAME');
  const c = new pg.Client(adminConfig(db));
  await c.connect();
  let created = false;
  try {
    await c.query('BEGIN');
    await ensureSystemRoles(c);
    await c.query(`INSERT INTO clients(slug, trade_name, legal_name) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING`, [slug, companyName, values['legal-name'] ?? companyName]);
    const client = (await c.query('SELECT id FROM clients WHERE slug = $1', [slug])).rows[0] as { id: string };
    let user = (await c.query('SELECT id FROM auth.users WHERE lower(email) = lower($1)', [email])).rows[0] as { id: string } | undefined;
    if (!user) {
      user = (await c.query(`INSERT INTO auth.users(email, name, email_verified) VALUES ($1, $2, true) RETURNING id`, [email.trim(), name])).rows[0] as { id: string };
      const hash = await hashPassword(password);
      await c.query(`INSERT INTO auth.accounts(user_id, provider_id, account_id, password_hash) VALUES ($1::uuid, 'credential', $3::text, $2)`, [user.id, hash, user.id]);
      created = true;
    }
    await c.query(`INSERT INTO memberships(user_id, client_id, role_id) SELECT $1::uuid, $2::uuid, id FROM roles WHERE key = 'client_admin' AND scope = 'CLIENT' ON CONFLICT (user_id, client_id) DO NOTHING`, [user.id, client.id]);
    await c.query(`INSERT INTO audit_logs(client_id, action, entity_type, entity_id, metadata) VALUES ($1::uuid, 'dev.access_provisioned', 'user', $2::uuid, $3::jsonb)`,
      [client.id, user.id, JSON.stringify({ via: 'apps/web/scripts/dev-access.ts', created })]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { await c.end(); }

  if (values.superadmin) await grantSuperadmin(db, email);
  console.log(created ? `Usuario ${email} creado en la empresa "${companyName}" (rol client_admin).` : `El usuario ${email} ya existía: no se modificó su contraseña; se aseguró su membresía.`);
  if (values.superadmin) console.log('Se asignó además el rol de plataforma superadmin (auditado).');
}

main().catch((e) => { console.error(`Error: ${(e as Error).message}`); process.exit(1); });
