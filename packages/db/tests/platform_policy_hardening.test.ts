// Pruebas REALES de la migracion 0003 (politica de plataforma) en una base desechable con 0001+0002+0003 aplicadas.
// Reemplaza a platform_policy_proposal.test.ts (la propuesta quedo superada por la migracion; sus dos casos se cubren en T1 y T3).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { connectionConfig, loadLocalEnv, type MarevixRole } from '../src/env.ts';
import { dropDatabase, ensureDatabase, ensureRoles } from '../scripts/bootstrap.ts';
import { migrate } from '../scripts/migrate.ts';
import { ensureSystemRoles, grantSuperadmin, revokeSuperadmin } from '../scripts/superadmin.ts';

loadLocalEnv();
const DB = `marevix_test_plat3_${Date.now()}`;
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = { CA: u(10), SUPER: u(20), SUPER_INACT: u(21), VIEWER: u(22), NONE: u(23), GHOST: u(99), R_VIEW: u(2) };
const open: pg.Client[] = [];
let admin: pg.Client;

before(async () => {
  await ensureRoles(); await ensureDatabase(DB); await migrate(DB);
  admin = new pg.Client(connectionConfig('admin', DB)); await admin.connect(); open.push(admin);
  await ensureSystemRoles(admin);
  await admin.query(`
    INSERT INTO clients(id,slug,trade_name,legal_name) VALUES ('${ID.CA}','a','A','A');
    INSERT INTO auth.users(id,email,name,status) VALUES
      ('${ID.SUPER}','super@t.test','Super','ACTIVE'),('${ID.SUPER_INACT}','si@t.test','SuperInactivo','INACTIVE'),
      ('${ID.VIEWER}','v@t.test','Viewer','ACTIVE'),('${ID.NONE}','n@t.test','Ninguno','ACTIVE');
    INSERT INTO platform_assignments(user_id,role_id) SELECT u.id, r.id FROM roles r, auth.users u WHERE r.key='superadmin' AND u.id IN ('${ID.SUPER}','${ID.SUPER_INACT}');
    INSERT INTO memberships(user_id,client_id,role_id) SELECT '${ID.VIEWER}','${ID.CA}', id FROM roles WHERE key='viewer';
    INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','A1');
    INSERT INTO audit_logs(client_id,action,entity_type) VALUES ('${ID.CA}','seed','x');`);
});
after(async () => { for (const c of open.reverse()) { try { await c.end(); } catch { /* cerrado */ } } await dropDatabase(DB); });

/** Conecta como `role`, declara contexto (undefined = sin set_config) y revierte al final. */
async function as<T>(role: MarevixRole, user: string | undefined, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client(connectionConfig(role, DB)); await c.connect();
  try {
    await c.query('BEGIN');
    if (user !== undefined) await c.query(`SELECT set_config('app.client_id','',true), set_config('app.user_id',$1,true)`, [user]);
    return await fn(c);
  } finally { try { await c.query('ROLLBACK'); } finally { await c.end(); } }
}
const count = async (c: pg.Client, t: string) => (await c.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n as number;
/** Ejecuta una sentencia dentro de un SAVEPOINT y devuelve 'ok' o el tipo de rechazo. */
async function attempt(c: pg.Client, sql: string): Promise<string> {
  await c.query('SAVEPOINT s');
  try { await c.query(sql); await c.query('RELEASE s'); return 'ok'; }
  catch (e) { await c.query('ROLLBACK TO s'); const m = (e as Error).message; return /row-level security/.test(m) ? 'rls' : /permission denied/.test(m) ? 'privilegio' : `otro:${m.slice(0, 60)}`; }
}
const CONTENT = ['campaigns', 'content_batches', 'content_items', 'channel_adaptations', 'change_requests', 'change_request_targets',
  'publications', 'adaptation_versions', 'approvals', 'audit_logs', 'clients', 'memberships'];
const NOT_ADMIN: [string, string | undefined][] = [
  ['usuario sin asignacion', ID.NONE], ['usuario con rol ordinario (viewer, miembro)', ID.VIEWER], ['superadmin con cuenta inactiva', ID.SUPER_INACT],
  ['uuid inexistente', ID.GHOST], ['sin contexto', undefined], ['user_id vacio', ''],
];

describe('T1 superadmin activo autorizado', () => {
  test('lee todo el contenido global y gestiona empresas, membresias, estado de usuarios y auditoria', async () => {
    await as('platform', ID.SUPER, async (c) => {
      // el superadmin ve exactamente lo que existe (vista del administrador local); las tablas sembradas tienen filas
      for (const t of CONTENT) assert.equal(await count(c, t), (await admin.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n, t);
      for (const t of ['campaigns', 'clients', 'memberships', 'audit_logs']) assert.equal(await count(c, t), 1, t);
      assert.equal(await count(c, 'auth.users'), 4);
      assert.equal((await c.query('SELECT public.app_is_platform_admin() ok')).rows[0].ok, true);
      assert.equal(await attempt(c, `INSERT INTO clients(slug,trade_name,legal_name) VALUES ('nueva','N','N')`), 'ok');
      assert.equal(await attempt(c, `UPDATE auth.users SET status='INACTIVE' WHERE id='${ID.NONE}'`), 'ok');
      assert.equal(await attempt(c, `INSERT INTO audit_logs(action,entity_type) VALUES ('x','x')`), 'ok');
      assert.equal(await attempt(c, `INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','x')`), 'privilegio', 'sigue sin escribir contenido (D16)');
    });
  });
});

describe('T2 quien no es superadmin activo no obtiene acceso global (SQL efectivo)', () => {
  for (const [name, user] of NOT_ADMIN) {
    test(name, async () => {
      await as('platform', user, async (c) => {
        for (const t of CONTENT) assert.equal(await count(c, t), 0, `${t} debe verse vacio`);
        assert.equal((await c.query('SELECT public.app_is_platform_admin() ok')).rows[0].ok, false);
        assert.equal(await attempt(c, `INSERT INTO clients(slug,trade_name,legal_name) VALUES ('x','x','x')`), 'rls');
        assert.equal(await attempt(c, `INSERT INTO audit_logs(action,entity_type) VALUES ('x','x')`), 'rls');
        assert.equal(await attempt(c, `INSERT INTO memberships(user_id,client_id,role_id) SELECT '${ID.NONE}','${ID.CA}',id FROM roles WHERE key='viewer'`), 'rls');
        // UPDATE de estado: con RLS no afecta filas
        const upd = await c.query(`UPDATE auth.users SET status='ACTIVE' WHERE id='${ID.SUPER_INACT}'`);
        assert.equal(upd.rowCount, 0, 'no puede reactivar cuentas');
      });
    });
  }
});

describe('T3 asignaciones: sin autoasignacion, sin modificacion, sin enumeracion', () => {
  test('marevix_platform no puede insertar, actualizar ni borrar en platform_assignments (ni siquiera como superadmin)', async () => {
    for (const user of [ID.NONE, ID.SUPER, ID.VIEWER, undefined]) {
      await as('platform', user, async (c) => {
        assert.equal(await attempt(c, `INSERT INTO platform_assignments(user_id,role_id) SELECT '${ID.NONE}', id FROM roles WHERE key='superadmin'`), 'privilegio');
        assert.equal(await attempt(c, `UPDATE platform_assignments SET role_id = role_id`), 'privilegio');
        assert.equal(await attempt(c, `DELETE FROM platform_assignments`), 'privilegio');
      });
    }
  });
  test('la autoasignacion fallida no concede acceso en la misma sesion', async () => {
    await as('platform', ID.NONE, async (c) => {
      await attempt(c, `INSERT INTO platform_assignments(user_id,role_id) SELECT '${ID.NONE}', id FROM roles WHERE key='superadmin'`);
      assert.equal(await count(c, 'campaigns'), 0);
    });
  });
  test('marevix_app, marevix_auth y marevix_owner tampoco pueden escribir asignaciones', async () => {
    for (const role of ['app', 'auth', 'owner'] as const) {
      await as(role, ID.NONE, async (c) => {
        const r = await attempt(c, `INSERT INTO platform_assignments(user_id,role_id) SELECT '${ID.NONE}', id FROM roles WHERE key='superadmin'`);
        assert.ok(r === 'privilegio' || r === 'rls', `${role}: ${r}`);
      });
    }
  });
  test('no hay enumeracion: cada declarado ve a lo sumo su propia fila', async () => {
    assert.equal(await as('platform', ID.NONE, (c) => count(c, 'platform_assignments')), 0);
    assert.equal(await as('platform', ID.VIEWER, (c) => count(c, 'platform_assignments')), 0);
    assert.equal(await as('platform', undefined, (c) => count(c, 'platform_assignments')), 0);
    assert.equal(await as('platform', ID.SUPER, (c) => count(c, 'platform_assignments')), 1);
    assert.deepEqual(await as('platform', ID.SUPER, async (c) => (await c.query('SELECT user_id FROM platform_assignments')).rows.map((r) => r.user_id)), [ID.SUPER]);
  });
});

describe('T4 lectura restringida de auth.users', () => {
  test('sin asignacion: solo la propia fila; sin contexto: ninguna', async () => {
    assert.equal(await as('platform', ID.NONE, (c) => count(c, 'auth.users')), 1);
    assert.equal(await as('platform', ID.VIEWER, (c) => count(c, 'auth.users')), 1);
    assert.equal(await as('platform', ID.GHOST, (c) => count(c, 'auth.users')), 0);
    assert.equal(await as('platform', undefined, (c) => count(c, 'auth.users')), 0);
    assert.equal(await as('platform', '', (c) => count(c, 'auth.users')), 0);
  });
  test('con asignacion de plataforma ve la lista completa', async () => {
    assert.equal(await as('platform', ID.SUPER, (c) => count(c, 'auth.users')), 4);
  });
  test('RESIDUAL documentado: un superadmin con cuenta inactiva conserva la asignacion y ve la lista de usuarios (no el contenido)', async () => {
    await as('platform', ID.SUPER_INACT, async (c) => {
      assert.equal(await count(c, 'auth.users'), 4);
      assert.equal(await count(c, 'campaigns'), 0);
    });
  });
  test('la plataforma solo puede actualizar la columna status', async () => {
    await as('platform', ID.SUPER, async (c) => {
      assert.equal(await attempt(c, `UPDATE auth.users SET email='x@x.test' WHERE id='${ID.NONE}'`), 'privilegio');
      assert.equal(await attempt(c, `DELETE FROM auth.users WHERE id='${ID.NONE}'`), 'privilegio');
    });
  });
});

describe('T5 contexto falsificado', () => {
  test('sin conocer un uuid de superadmin no hay forma de descubrirlo con la credencial de plataforma', async () => {
    await as('platform', ID.NONE, async (c) => {
      assert.equal(await count(c, 'platform_assignments'), 0);
      assert.deepEqual((await c.query('SELECT id FROM auth.users')).rows.map((r) => r.id), [ID.NONE]);
    });
  });
  test('RESIDUAL documentado: quien tenga la credencial y conozca el uuid de un superadmin ACTIVO puede declararlo', async () => {
    // El SQL no puede verificar identidad. Esta prueba existe para que el riesgo quede visible: si deja de cumplirse, se actualiza el informe.
    assert.equal(await as('platform', ID.SUPER, (c) => count(c, 'campaigns')), 1);
  });
  test('declarar el uuid de un superadmin INACTIVO tampoco sirve', async () => {
    assert.equal(await as('platform', ID.SUPER_INACT, (c) => count(c, 'campaigns')), 0);
  });
});

describe('T6 recursion y errores de permiso', () => {
  test('todas las tablas y la vista se leen sin error para superadmin, no superadmin y sin contexto', async () => {
    const all = [...CONTENT, 'auth.users', 'platform_assignments', 'content_batch_status', 'roles', 'permissions', 'role_permissions', 'channels', 'review_transitions'];
    for (const user of [ID.SUPER, ID.NONE, undefined]) {
      await as('platform', user, async (c) => { for (const t of all) await c.query(`SELECT count(*) FROM ${t}`); });
    }
    await as('app', ID.VIEWER, async (c) => { await c.query('SELECT count(*) FROM auth.users'); await c.query('SELECT count(*) FROM platform_assignments'); });
  });
});

describe('T7 privilegios de la funcion auxiliar', () => {
  test('SECURITY INVOKER, search_path fijo, dueno marevix_owner y EXECUTE solo para owner y platform', async () => {
    const f = (await admin.query(`SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) owner, p.provolatile,
        has_function_privilege('marevix_platform', p.oid, 'EXECUTE') plat, has_function_privilege('marevix_app', p.oid, 'EXECUTE') app,
        has_function_privilege('marevix_auth', p.oid, 'EXECUTE') auth, has_function_privilege('public', p.oid, 'EXECUTE') pub
        FROM pg_proc p WHERE p.proname = 'app_is_platform_admin'`)).rows[0];
    assert.equal(f.prosecdef, false);
    assert.deepEqual(f.proconfig, ['search_path=pg_catalog']);
    assert.equal(f.owner, 'marevix_owner');
    assert.equal(f.provolatile, 's');
    assert.deepEqual([f.plat, f.app, f.auth, f.pub], [true, false, false, false]);
  });
  test('marevix_app no puede ejecutarla', async () => {
    await as('app', ID.VIEWER, async (c) => assert.equal(await attempt(c, 'SELECT public.app_is_platform_admin()'), 'privilegio'));
  });
  test('la plataforma no puede crear objetos que sombreen tablas o funciones (sin CREATE ni TEMP)', async () => {
    await as('platform', ID.SUPER, async (c) => {
      for (const sql of ['CREATE TEMP TABLE platform_assignments(i int)', 'CREATE TABLE public.x(i int)', 'CREATE TABLE auth.x(i int)',
        'CREATE FUNCTION public.f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$', 'CREATE SCHEMA evil']) {
        assert.equal(await attempt(c, sql), 'privilegio', sql);
      }
    });
  });
});

describe('T8 permisos de los cuatro roles', () => {
  test('atributos: sin superusuario, sin BYPASSRLS, sin herencia ni membresias entre ellos', async () => {
    const rows = (await admin.query(`SELECT rolname, rolsuper, rolbypassrls, rolinherit, rolcreatedb, rolcreaterole, rolreplication,
      (SELECT count(*)::int FROM pg_auth_members m WHERE m.member = r.oid OR m.roleid = r.oid) memb FROM pg_roles r WHERE rolname LIKE 'marevix\\_%' ORDER BY 1`)).rows;
    assert.deepEqual(rows.map((r) => r.rolname), ['marevix_app', 'marevix_auth', 'marevix_owner', 'marevix_platform']);
    for (const r of rows) assert.deepEqual([r.rolsuper, r.rolbypassrls, r.rolinherit, r.rolcreatedb, r.rolcreaterole, r.rolreplication, r.memb], [false, false, false, false, false, false, 0], r.rolname);
  });
  test('privilegios de tabla: matriz esperada sobre platform_assignments, auth.users y contenido', async () => {
    const has = async (role: string, tbl: string, priv: string) => (await admin.query('SELECT has_table_privilege($1,$2,$3) v', [role, tbl, priv])).rows[0].v as boolean;
    assert.deepEqual(await Promise.all(['INSERT', 'UPDATE', 'DELETE'].map((p) => has('marevix_platform', 'platform_assignments', p))), [false, false, false]);
    assert.deepEqual(await Promise.all(['INSERT', 'UPDATE', 'DELETE'].map((p) => has('marevix_app', 'platform_assignments', p))), [false, false, false]);
    assert.equal(await has('marevix_auth', 'platform_assignments', 'SELECT'), false);
    assert.equal(await has('marevix_auth', 'campaigns', 'SELECT'), false, 'auth no ve contenido');
    assert.equal(await has('marevix_platform', 'campaigns', 'INSERT'), false);
    assert.equal(await has('marevix_app', 'campaigns', 'DELETE'), false);
    assert.equal(await has('marevix_app', 'auth.accounts', 'SELECT'), false, 'la app no ve hashes');
    assert.equal(await has('marevix_platform', 'auth.accounts', 'SELECT'), false);
  });
  test('no hay politicas para PUBLIC y todas las de plataforma estan condicionadas (ninguna USING true salvo ninguna)', async () => {
    assert.equal((await admin.query(`SELECT count(*)::int n FROM pg_policies WHERE 'public' = ANY(roles)`)).rows[0].n, 0);
    const open = (await admin.query(`SELECT tablename, policyname FROM pg_policies WHERE 'marevix_platform' = ANY(roles) AND (qual = 'true' OR with_check = 'true')`)).rows;
    assert.deepEqual(open, []);
  });
  test('marevix_app sigue aislada: sin contexto no ve nada y las asignaciones solo la propia', async () => {
    assert.equal(await as('app', undefined, (c) => count(c, 'campaigns')), 0);
    assert.equal(await as('app', ID.NONE, (c) => count(c, 'platform_assignments')), 0);
  });
});

describe('T9 bootstrap explicito del primer superadmin y revocacion sin desactivar la cuenta', () => {
  test('el operador (administrador local) asigna superadmin; la asignacion queda auditada y es idempotente', async () => {
    assert.equal(await as('platform', ID.NONE, (c) => count(c, 'campaigns')), 0);
    const r1 = await grantSuperadmin(DB, 'n@t.test');
    assert.equal(r1.created, true);
    assert.equal((await grantSuperadmin(DB, 'N@T.TEST')).created, false);
    assert.equal(await as('platform', ID.NONE, (c) => count(c, 'campaigns')), 1, 'ahora si es superadmin');
    const aud = await admin.query(`SELECT count(*)::int n FROM audit_logs WHERE action='platform.superadmin_granted' AND entity_id='${ID.NONE}' AND client_id IS NULL`);
    assert.equal(aud.rows[0].n, 1);
  });
  test('revocar elimina el acceso sin tocar el estado de la cuenta', async () => {
    const r = await revokeSuperadmin(DB, 'n@t.test');
    assert.equal(r.removed, true);
    assert.equal(await as('platform', ID.NONE, (c) => count(c, 'campaigns')), 0);
    assert.equal((await admin.query(`SELECT status FROM auth.users WHERE id='${ID.NONE}'`)).rows[0].status, 'ACTIVE');
  });
  test('no se asigna a cuentas inactivas ni a usuarios inexistentes', async () => {
    await assert.rejects(() => grantSuperadmin(DB, 'si@t.test'), /no esta ACTIVE/);
    await assert.rejects(() => grantSuperadmin(DB, 'nadie@t.test'), /No existe un usuario/);
  });
  test('marevix_owner NO puede dar de alta superadmins (FORCE RLS): el bootstrap exige el administrador local', async () => {
    const o = new pg.Client(connectionConfig('owner', DB)); await o.connect(); open.push(o);
    await o.query('BEGIN');
    const r = await attempt(o, `INSERT INTO platform_assignments(user_id,role_id) SELECT '${ID.NONE}', id FROM roles WHERE key='superadmin'`);
    await o.query('ROLLBACK');
    assert.ok(r === 'rls' || r === 'privilegio', r);
  });
});
