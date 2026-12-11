// Cierre de seguridad de Fase 1: escalada de privilegios en membresias (migracion 0002).
// Casos autorizados y NO autorizados, con login real como marevix_app / marevix_platform y base desechable.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { connectionConfig, loadLocalEnv, type MarevixRole } from '../src/env.ts';
import { dropDatabase, ensureDatabase, ensureRoles } from '../scripts/bootstrap.ts';
import { migrate } from '../scripts/migrate.ts';

loadLocalEnv();
const DB = `marevix_test_members_${Date.now()}`;
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = {
  R_SUPER: u(1), R_CADMIN: u(2), R_EDITOR: u(3), R_VIEWER: u(5), CA: u(10), CB: u(11),
  ADMIN_A: u(20), ADMIN_A2: u(21), EDITOR_A: u(22), VIEWER_A: u(23), OUT: u(24), ADMIN_B: u(25), SUPER: u(26),
};
let admin: pg.Client;
const open: pg.Client[] = [];
async function login(role: MarevixRole): Promise<pg.Client> {
  const c = new pg.Client(connectionConfig(role, DB)); await c.connect(); open.push(c); return c;
}
/** Fija el contexto como lo haria withTenant, pero en una transaccion propia que SIEMPRE se revierte (cada caso es independiente). */
async function asApp<T>(c: pg.Client, clientId: string, userId: string, fn: () => Promise<T>): Promise<T> {
  await c.query('BEGIN');
  try {
    await c.query(`SELECT set_config('app.client_id',$1,true), set_config('app.user_id',$2,true)`, [clientId, userId]);
    return await fn();
  } finally { await c.query('ROLLBACK'); }
}
const rejects = (c: pg.Client, sql: string, re: RegExp, msg: string) => asApp(c, ID.CA, ID.VIEWER_A, async () => {
  await c.query('SAVEPOINT x');
  await assert.rejects(() => c.query(sql), (e: Error) => { assert.match(e.message, re, `${msg}: ${e.message}`); return true; }, msg);
});
const status = async (user: string, client: string) =>
  (await admin.query('SELECT status FROM memberships WHERE user_id=$1 AND client_id=$2', [user, client])).rows[0]?.status as string | undefined;

before(async () => {
  await ensureRoles(); await ensureDatabase(DB); await migrate(DB);
  admin = new pg.Client(connectionConfig('admin', DB)); await admin.connect(); open.push(admin);
  await admin.query(`
    DELETE FROM roles; INSERT INTO roles(id,key,name,scope) VALUES ('${ID.R_SUPER}','superadmin','Superadministrador','PLATFORM'),
      ('${ID.R_CADMIN}','client_admin','Administrador de cliente','CLIENT'),('${ID.R_EDITOR}','editor','Editor','CLIENT'),
      ('${ID.R_VIEWER}','viewer','Visualizador','CLIENT');
    INSERT INTO clients(id,slug,trade_name,legal_name) VALUES ('${ID.CA}','a','A','A'),('${ID.CB}','b','B','B');
    INSERT INTO auth.users(id,email,name) VALUES
      ('${ID.ADMIN_A}','admin1@t.test','Admin A1'),('${ID.ADMIN_A2}','admin2@t.test','Admin A2'),('${ID.EDITOR_A}','ed@t.test','Editor A'),
      ('${ID.VIEWER_A}','vw@t.test','Viewer A'),('${ID.OUT}','out@t.test','Fuera'),('${ID.ADMIN_B}','adminb@t.test','Admin B'),('${ID.SUPER}','su@t.test','Super');
    INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.SUPER}','${ID.R_SUPER}');
    INSERT INTO memberships(user_id,client_id,role_id) VALUES
      ('${ID.ADMIN_A}','${ID.CA}','${ID.R_CADMIN}'),('${ID.ADMIN_A2}','${ID.CA}','${ID.R_CADMIN}'),('${ID.EDITOR_A}','${ID.CA}','${ID.R_EDITOR}'),
      ('${ID.VIEWER_A}','${ID.CA}','${ID.R_VIEWER}'),('${ID.ADMIN_B}','${ID.CB}','${ID.R_CADMIN}');
    INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','A1');`);
});
after(async () => { for (const c of open.reverse()) { try { await c.end(); } catch { /* cerrado */ } } await dropDatabase(DB); });

describe('NO autorizado: la app ordinaria no puede escalar privilegios en membresias', () => {
  test('un viewer no puede crear membresias (ni para un usuario existente ni como admin propio)', async () => {
    const app = await login('app');
    await rejects(app, `INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.OUT}','${ID.CA}','${ID.R_VIEWER}')`, /permission denied/i, 'agregar usuario existente');
    await rejects(app, `INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.OUT}','${ID.CA}','${ID.R_CADMIN}')`, /permission denied/i, 'agregar usuario como admin');
    assert.equal(await status(ID.OUT, ID.CA), undefined, 'no se creo ninguna membresia');
  });

  test('ni siquiera un client_admin puede crear membresias directamente (queda para la invitacion, etapa 4)', async () => {
    const app = await login('app');
    await asApp(app, ID.CA, ID.ADMIN_A, async () => {
      await assert.rejects(() => app.query(`INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.OUT}','${ID.CA}','${ID.R_VIEWER}')`), /permission denied/i);
    });
  });

  test('nadie con marevix_app puede cambiar role_id: el viewer no se sube a admin; el admin tampoco reasigna roles', async () => {
    const app = await login('app');
    for (const who of [ID.VIEWER_A, ID.ADMIN_A]) {
      await asApp(app, ID.CA, who, async () => {
        await assert.rejects(() => app.query(`UPDATE memberships SET role_id='${ID.R_CADMIN}' WHERE user_id='${ID.VIEWER_A}'`), /permission denied/i, `role_id por ${who}`);
      });
    }
    const role = (await admin.query('SELECT role_id FROM memberships WHERE user_id=$1', [ID.VIEWER_A])).rows[0].role_id;
    assert.equal(role, ID.R_VIEWER);
  });

  test('viewer y editor no pueden desactivar a nadie (0 filas afectadas)', async () => {
    const app = await login('app');
    for (const who of [ID.VIEWER_A, ID.EDITOR_A]) {
      await asApp(app, ID.CA, who, async () => {
        const r = await app.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.ADMIN_A2}'`);
        assert.equal(r.rowCount, 0, `${who} no desactiva a un admin`);
        const r2 = await app.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.EDITOR_A}' AND user_id<>'${who}'`);
        assert.equal(r2.rowCount, 0);
      });
    }
    assert.equal(await status(ID.ADMIN_A2, ID.CA), 'ACTIVE');
  });

  test('un client_admin no puede desactivarse a si mismo, ni reactivar, ni dejar status ACTIVE, ni tocar otra empresa', async () => {
    const app = await login('app');
    await asApp(app, ID.CA, ID.ADMIN_A, async () => {
      assert.equal((await app.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.ADMIN_A}'`)).rowCount, 0, 'no a si mismo');
      await app.query('SAVEPOINT s');
      await assert.rejects(() => app.query(`UPDATE memberships SET status='ACTIVE' WHERE user_id='${ID.EDITOR_A}'`), /row-level security/i, 'el cambio debe ser a INACTIVE');
      await app.query('ROLLBACK TO s');
      assert.equal((await app.query(`UPDATE memberships SET status='INACTIVE' WHERE client_id='${ID.CB}'`)).rowCount, 0, 'otra empresa: 0 filas');
    });
    // contexto falsificado: admin de A declarando la empresa B
    await asApp(app, ID.CB, ID.ADMIN_A, async () => {
      assert.equal((await app.query(`UPDATE memberships SET status='INACTIVE' WHERE client_id='${ID.CB}'`)).rowCount, 0);
    });
    assert.equal(await status(ID.ADMIN_B, ID.CB), 'ACTIVE');
  });

  test('la app no puede tocar platform_assignments (ni siquiera para darse de alta como superadmin)', async () => {
    const app = await login('app');
    await asApp(app, ID.CA, ID.VIEWER_A, async () => {
      await assert.rejects(() => app.query(`INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.VIEWER_A}','${ID.R_SUPER}')`), /permission denied/i);
    });
  });
});

describe('Autorizado: la capacidad administrativa se conserva', () => {
  test('un client_admin activo desactiva la membresia de otro usuario de su empresa (ACTIVE a INACTIVE), que pierde el acceso', async () => {
    const app = await login('app');
    await app.query('BEGIN');
    try {
      await app.query(`SELECT set_config('app.client_id',$1,true), set_config('app.user_id',$2,true)`, [ID.CA, ID.ADMIN_A]);
      assert.equal((await app.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.EDITOR_A}'`)).rowCount, 1);
      assert.equal((await app.query(`SELECT status FROM memberships WHERE user_id='${ID.EDITOR_A}'`)).rows[0].status, 'INACTIVE');
      await app.query(`SELECT set_config('app.user_id',$1,true)`, [ID.EDITOR_A]);
      assert.equal((await app.query('SELECT count(*)::int n FROM campaigns')).rows[0].n, 0, 'el usuario desactivado ya no ve contenido');
    } finally { await app.query('ROLLBACK'); }
    assert.equal(await status(ID.EDITOR_A, ID.CA), 'ACTIVE', 'la prueba no deja rastro');
  });

  test('un admin desactivado pierde la facultad de administrar', async () => {
    await admin.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.ADMIN_A2}'`);
    try {
      const app = await login('app');
      await asApp(app, ID.CA, ID.ADMIN_A2, async () => {
        assert.equal((await app.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.VIEWER_A}'`)).rowCount, 0);
      });
    } finally { await admin.query(`UPDATE memberships SET status='ACTIVE' WHERE user_id='${ID.ADMIN_A2}'`); }
  });

  test('plataforma: crea membresias, cambia roles y reactiva (la via autorizada, hasta que exista la invitacion)', async () => {
    const plat = await login('platform');
    await plat.query('BEGIN');
    try {
      await plat.query(`SELECT set_config('app.client_id','',true), set_config('app.user_id',$1,true)`, [ID.SUPER]);
      assert.equal((await plat.query(`INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.OUT}','${ID.CA}','${ID.R_VIEWER}')`)).rowCount, 1);
      assert.equal((await plat.query(`UPDATE memberships SET role_id='${ID.R_EDITOR}' WHERE user_id='${ID.OUT}'`)).rowCount, 1);
      assert.equal((await plat.query(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.OUT}'`)).rowCount, 1);
      assert.equal((await plat.query(`UPDATE memberships SET status='ACTIVE' WHERE user_id='${ID.OUT}'`)).rowCount, 1);
    } finally { await plat.query('ROLLBACK'); }
  });

  test('el aislamiento de lectura de empresas no cambio: cada miembro ve solo su empresa', async () => {
    const app = await login('app');
    await asApp(app, ID.CA, ID.VIEWER_A, async () => {
      assert.equal((await app.query('SELECT count(*)::int n FROM campaigns')).rows[0].n, 1);
      assert.equal((await app.query('SELECT count(*)::int n FROM memberships WHERE client_id <> $1', [ID.CA])).rows[0].n, 0);
    });
  });
});
