// Evalua la VIABILIDAD de la propuesta docs/fase1/propuesta_politica_plataforma.sql en una base desechable.
// La propuesta NO forma parte de las migraciones y no se aplica a marevix_dev.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { connectionConfig, loadLocalEnv } from '../src/env.ts';
import { dropDatabase, ensureDatabase, ensureRoles } from '../scripts/bootstrap.ts';
import { migrate } from '../scripts/migrate.ts';

loadLocalEnv();
const DB = `marevix_test_platpol_${Date.now()}`;
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = { R_SUPER: u(1), CA: u(10), SUPER: u(20), NONE: u(21) };
const proposal = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'fase1', 'propuesta_politica_plataforma.sql'), 'utf8');
const open: pg.Client[] = [];
let admin: pg.Client;

before(async () => {
  await ensureRoles(); await ensureDatabase(DB); await migrate(DB);
  const owner = new pg.Client(connectionConfig('owner', DB)); await owner.connect(); open.push(owner);
  await owner.query(proposal);                                  // solo en la base desechable
  admin = new pg.Client(connectionConfig('admin', DB)); await admin.connect(); open.push(admin);
  await admin.query(`
    INSERT INTO roles(id,key,name,scope) VALUES ('${ID.R_SUPER}','superadmin','Superadministrador','PLATFORM');
    INSERT INTO clients(id,slug,trade_name,legal_name) VALUES ('${ID.CA}','a','A','A');
    INSERT INTO auth.users(id,email,name) VALUES ('${ID.SUPER}','s@t.test','S'),('${ID.NONE}','n@t.test','N');
    INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.SUPER}','${ID.R_SUPER}');
    INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','A1');`);
});
after(async () => { for (const c of open.reverse()) { try { await c.end(); } catch { /* cerrado */ } } await dropDatabase(DB); });

async function asPlatform<T>(userId: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client(connectionConfig('platform', DB)); await c.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SELECT set_config('app.client_id','',true), set_config('app.user_id',$1,true)`, [userId]);
    return await fn(c);
  } finally { try { await c.query('ROLLBACK'); } finally { await c.end(); } }
}

test('con la propuesta: el superadmin real conserva lectura global y gestion; el usuario sin asignacion no ve ni gestiona nada', async () => {
  assert.equal(await asPlatform(ID.SUPER, async (c) => (await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n), 1);
  assert.equal(await asPlatform(ID.SUPER, async (c) => (await c.query('SELECT count(*)::int n FROM clients')).rows[0].n), 1);
  assert.equal(await asPlatform(ID.NONE, async (c) => (await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n), 0);
  assert.equal(await asPlatform(ID.NONE, async (c) => (await c.query('SELECT count(*)::int n FROM clients')).rows[0].n), 0);
  assert.equal(await asPlatform('00000000-0000-4000-8000-0000000000ff', async (c) => (await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n), 0, 'usuario inexistente');
  await asPlatform(ID.NONE, async (c) => {
    await assert.rejects(() => c.query(`INSERT INTO clients(slug,trade_name,legal_name) VALUES ('x','x','x')`), /row-level security/i);
  });
  await asPlatform(ID.SUPER, async (c) => {
    assert.equal((await c.query(`INSERT INTO clients(slug,trade_name,legal_name) VALUES ('nueva','Nueva','Nueva')`)).rowCount, 1);
    await c.query('SAVEPOINT s');
    await assert.rejects(() => c.query(`INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','x')`), /permission denied|row-level security/i, 'sigue sin escribir contenido');
  });
});

test('con la propuesta: un superadmin con cuenta global inactiva pierde la lectura', async () => {
  await admin.query(`UPDATE auth.users SET status='INACTIVE' WHERE id='${ID.SUPER}'`);
  try {
    assert.equal(await asPlatform(ID.SUPER, async (c) => (await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n), 0);
  } finally { await admin.query(`UPDATE auth.users SET status='ACTIVE' WHERE id='${ID.SUPER}'`); }
});
