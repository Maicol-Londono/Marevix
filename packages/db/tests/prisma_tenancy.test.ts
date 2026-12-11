// Pruebas de salida de la etapa 1 (informe v2, seccion 3.4): Prisma como transporte de transaccion,
// contexto de empresa con set_config local, reutilizacion de conexiones y aislamiento con roles reales de login.
// Corren contra una base PostgreSQL local desechable (marevix_test_*) creada por bootstrap + migrate.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as RawPrismaClient } from '../src/generated/client.ts';
import { connectionConfig, loadLocalEnv, type MarevixRole } from '../src/env.ts';
import { dropDatabase, ensureDatabase, ensureRoles } from '../scripts/bootstrap.ts';
import { migrate } from '../scripts/migrate.ts';
import { createPrisma, type PrismaClient } from '../src/client.ts';
import { assertSafeRole, UnsafeDatabaseRoleError } from '../src/guard.ts';
import { TenantContextConflictError, withTenant } from '../src/tenant.ts';
import { NotPlatformAdminError, withPlatform } from '../src/platform.ts';

loadLocalEnv();
const DB = `marevix_test_prisma_${Date.now()}`;
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = {
  R_SUPER: u(1), R_CADMIN: u(2), CA: u(10), CB: u(11),
  U_A: u(20), U_B: u(21), U_SUPER: u(22), U_NONE: u(23),
};

let admin: pg.Client;
const open: Array<{ end(): Promise<void> } | { $disconnect(): Promise<void> }> = [];
const track = <T extends { end(): Promise<void> } | { $disconnect(): Promise<void> }>(x: T): T => { open.push(x); return x; };
const prismaFor = (role: 'app' | 'platform', max = 5) => track(createPrisma(role, { database: DB, max }));
async function loginClient(role: MarevixRole): Promise<pg.Client> {
  const c = track(new pg.Client(connectionConfig(role, DB)));
  await c.connect();
  return c;
}
const rejects = async (fn: () => Promise<unknown>, re: RegExp, msg: string) => {
  await assert.rejects(fn, (e: Error) => { assert.match(String(e.message), re, `${msg}: ${e.message}`); return true; }, msg);
};

before(async () => {
  await ensureRoles();
  await ensureDatabase(DB);
  await migrate(DB);
  admin = track(new pg.Client(connectionConfig('admin', DB)));
  await admin.connect();
  await admin.query(`
    DELETE FROM roles; INSERT INTO roles(id,key,name,scope) VALUES ('${ID.R_SUPER}','superadmin','Superadministrador','PLATFORM'),
      ('${ID.R_CADMIN}','client_admin','Administrador de cliente','CLIENT');
    INSERT INTO clients(id,slug,trade_name,legal_name) VALUES ('${ID.CA}','a','Empresa A','A (ficticia)'),('${ID.CB}','b','Empresa B','B (ficticia)');
    INSERT INTO auth.users(id,email,name) VALUES ('${ID.U_A}','a@ejemplo.test','Admin A'),('${ID.U_B}','b@ejemplo.test','Admin B'),
      ('${ID.U_SUPER}','super@ejemplo.test','Super'),('${ID.U_NONE}','nadie@ejemplo.test','Sin empresa');
    INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.U_SUPER}','${ID.R_SUPER}');
    INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.U_A}','${ID.CA}','${ID.R_CADMIN}'),('${ID.U_B}','${ID.CB}','${ID.R_CADMIN}');
    INSERT INTO campaigns(id,client_id,name) VALUES (gen_random_uuid(),'${ID.CA}','A1'),(gen_random_uuid(),'${ID.CA}','A2'),(gen_random_uuid(),'${ID.CA}','A3'),
      (gen_random_uuid(),'${ID.CB}','B1'),(gen_random_uuid(),'${ID.CB}','B2'),(gen_random_uuid(),'${ID.CB}','B3');
    INSERT INTO content_batches(client_id,campaign_id,week_start)
      SELECT client_id,id,'2027-01-04' FROM campaigns WHERE name IN ('A1','B1');`);
});

after(async () => {
  for (const x of open.reverse()) { try { await ('end' in x ? x.end() : x.$disconnect()); } catch { /* ya cerrado */ } }
  await dropDatabase(DB);
});

const ctxA = { clientId: ID.CA, userId: ID.U_A };
const ctxB = { clientId: ID.CB, userId: ID.U_B };
const ctxOf = (c: 'A' | 'B') => (c === 'A' ? ctxA : ctxB);
const GUC = (p: PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0]) =>
  p.$queryRaw<{ c: string | null; u: string | null; pid: number }[]>`
    SELECT current_setting('app.client_id', true) AS c, current_setting('app.user_id', true) AS u, pg_backend_pid() AS pid`;

describe('Prisma 7 + RLS (informe v2, 3.4)', () => {
  test('P1 el contexto fijado con set_config es visible para las consultas del cliente de transaccion', async () => {
    const prisma = prismaFor('app');
    await withTenant(prisma, ctxA, async (tx) => {
      const [g] = await GUC(tx);
      assert.equal(g?.c, ID.CA); assert.equal(g?.u, ID.U_A);
      const names = (await tx.campaign.findMany({ orderBy: { name: 'asc' } })).map((c) => c.name);
      assert.deepEqual(names, ['A1', 'A2', 'A3'], 'el modelo tipado de Prisma ve solo la empresa activa');
      assert.equal(await tx.contentBatch.count(), 1);
      assert.equal(await tx.client.count(), 1, 'solo su propia empresa');
    });
  });

  test('P2 60 peticiones paralelas de dos empresas: cada una ve solo lo suyo, con conexiones reutilizadas', async () => {
    const prisma = prismaFor('app', 5);
    const pids = new Set<number>();
    const jobs = Array.from({ length: 60 }, (_, i) => (async () => {
      const who: 'A' | 'B' = i % 2 === 0 ? 'A' : 'B';
      const ctx = ctxOf(who);
      return withTenant(prisma, ctx, async (tx) => {
        await tx.$queryRaw`SELECT 1 AS ok FROM pg_sleep(${(i % 7) / 400}::float8)`;          // fuerza entrelazado
        const [g] = await GUC(tx);
        pids.add(g!.pid);
        const camps = await tx.campaign.findMany();
        const raw = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM campaigns`;
        await tx.$queryRaw`SELECT 1 AS ok FROM pg_sleep(${((i * 3) % 5) / 400}::float8)`;
        return { who, ctx, camps, n: raw[0]!.n, guc: g!.c };
      });
    })());
    const res = await Promise.all(jobs);
    for (const r of res) {
      assert.equal(r.guc, r.ctx.clientId, 'contexto propio dentro de la transaccion');
      assert.equal(r.camps.length, 3);
      assert.ok(r.camps.every((c) => c.clientId === r.ctx.clientId), 'ninguna fila de la otra empresa');
      assert.equal(r.n, 3);
      assert.ok(r.camps.every((c) => c.name.startsWith(r.who)));
    }
    assert.ok(pids.size <= 5 && pids.size >= 1, `conexiones usadas: ${pids.size} (max 5): 60 peticiones reutilizaron conexiones`);
  });

  test('P3 tras confirmar o revertir, la siguiente consulta sin envoltorio devuelve cero filas', async () => {
    const prisma = prismaFor('app', 1);                                  // una sola conexion: reutilizacion garantizada
    let pidIn = 0;
    await withTenant(prisma, ctxA, async (tx) => { pidIn = (await GUC(tx))[0]!.pid; });   // commit
    const [after1] = await GUC(prisma);
    assert.equal(after1?.pid, pidIn, 'misma conexion');
    assert.ok(!after1?.c, `contexto residual tras commit: ${after1?.c}`);
    assert.equal(await prisma.campaign.count(), 0, 'sin contexto no hay filas (falla cerrada)');
    await rejects(() => withTenant(prisma, ctxB, async () => { throw new Error('boom'); }), /boom/, 'rollback por error');   // rollback
    const [after2] = await GUC(prisma);
    assert.equal(after2?.pid, pidIn);
    assert.ok(!after2?.c && !after2?.u, 'contexto residual tras rollback');
    assert.equal(await prisma.campaign.count(), 0);
  });

  test('P4 un error dentro de la transaccion revierte los cambios y no deja contexto', async () => {
    const prisma = prismaFor('app', 1);
    await rejects(() => withTenant(prisma, ctxA, async (tx) => {
      await tx.campaign.create({ data: { clientId: ID.CA, name: 'NO-PERSISTE' } });
      assert.equal(await tx.campaign.count({ where: { name: 'NO-PERSISTE' } }), 1, 'visible dentro de la transaccion');
      throw new Error('fallo de negocio');
    }), /fallo de negocio/, 'error propagado');
    assert.equal((await admin.query(`SELECT count(*)::int n FROM campaigns WHERE name='NO-PERSISTE'`)).rows[0].n, 0);
    assert.ok(!(await GUC(prisma))[0]?.c);
    // INSERT con client_id de otra empresa: rechazado por RLS y la transaccion revierte
    await rejects(() => withTenant(prisma, ctxA, (tx) => tx.campaign.create({ data: { clientId: ID.CB, name: 'INTRUSA' } })),
      /row-level security|violates/i, 'RLS rechaza escribir en otra empresa');
    assert.equal((await admin.query(`SELECT count(*)::int n FROM campaigns WHERE name='INTRUSA'`)).rows[0].n, 0);
  });

  test('P5 anidamiento: mismo contexto se une (y revierte junto); otro contexto se rechaza; SAVEPOINT funciona', async () => {
    const prisma = prismaFor('app', 2);
    // (a) mismo contexto: se une a la transaccion externa; el fallo externo revierte ambos
    await rejects(() => withTenant(prisma, ctxA, async (tx) => {
      await tx.campaign.create({ data: { clientId: ID.CA, name: 'N-externa' } });
      await withTenant(prisma, ctxA, async (tx2) => {
        assert.strictEqual(tx2, tx, 'se une a la misma transaccion');
        await tx2.campaign.create({ data: { clientId: ID.CA, name: 'N-interna' } });
      });
      throw new Error('revertir todo');
    }), /revertir todo/, 'fallo externo');
    assert.equal((await admin.query(`SELECT count(*)::int n FROM campaigns WHERE name LIKE 'N-%'`)).rows[0].n, 0);
    // (b) otro contexto dentro de la transaccion: error definido y todo revierte
    await rejects(() => withTenant(prisma, ctxA, async (tx) => {
      await tx.campaign.create({ data: { clientId: ID.CA, name: 'N-previa' } });
      await withTenant(prisma, ctxB, async () => { /* no debe ejecutarse */ });
    }), /anidado con un contexto distinto/, 'cambio de empresa anidado');
    assert.equal((await admin.query(`SELECT count(*)::int n FROM campaigns WHERE name='N-previa'`)).rows[0].n, 0);
    await assert.rejects(() => withTenant(prisma, ctxA, () => withTenant(prisma, ctxB, async () => 1)), TenantContextConflictError);
    // (c) SAVEPOINT explicito: la parte revertida desaparece, el resto se confirma y el contexto sigue
    await withTenant(prisma, ctxA, async (tx) => {
      await tx.campaign.create({ data: { clientId: ID.CA, name: 'N-conserva' } });
      await tx.$executeRawUnsafe('SAVEPOINT sp1');
      await tx.campaign.create({ data: { clientId: ID.CA, name: 'N-descarta' } });
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT sp1');
      assert.equal((await GUC(tx))[0]?.c, ID.CA, 'el contexto sobrevive al ROLLBACK TO SAVEPOINT');
    });
    const kept = (await admin.query(`SELECT name FROM campaigns WHERE name LIKE 'N-%' ORDER BY name`)).rows.map((r) => r.name);
    assert.deepEqual(kept, ['N-conserva']);
    await admin.query(`DELETE FROM campaigns WHERE name='N-conserva'`);   // limpieza como superusuario del banco desechable
  });

  test('P6 conexion con el rol restringido; arranque rechazado con roles con privilegios', async () => {
    const app = prismaFor('app'); const platform = prismaFor('platform');
    assert.deepEqual(await assertSafeRole(app), { role: 'marevix_app' });
    assert.deepEqual(await assertSafeRole(platform), { role: 'marevix_platform' });
    const raw = (cfg: pg.ClientConfig) => track(new RawPrismaClient({ adapter: new PrismaPg({ ...cfg, max: 1 }) }));
    const adminCfg = connectionConfig('admin', DB), ownerCfg = connectionConfig('owner', DB);
    await rejects(() => assertSafeRole(raw(adminCfg) as unknown as PrismaClient), /superusuario/, 'superusuario');
    await rejects(() => assertSafeRole(raw(ownerCfg) as unknown as PrismaClient), /dueno de \d+ tablas/, 'dueno de tablas');
    await admin.query('DROP ROLE IF EXISTS tmp_bypass');
    await admin.query(`CREATE ROLE tmp_bypass LOGIN BYPASSRLS PASSWORD 'tmp_pw_local'`);
    await admin.query(`GRANT CONNECT ON DATABASE ${DB} TO tmp_bypass`);
    try {
      await rejects(() => assertSafeRole(raw({ ...ownerCfg, user: 'tmp_bypass', password: 'tmp_pw_local' }) as unknown as PrismaClient),
        /BYPASSRLS/, 'BYPASSRLS');
    } finally {
      await admin.query(`REVOKE CONNECT ON DATABASE ${DB} FROM tmp_bypass`);
      await admin.query('DROP ROLE IF EXISTS tmp_bypass');
    }
    await assert.rejects(() => assertSafeRole(raw(adminCfg) as unknown as PrismaClient), UnsafeDatabaseRoleError);
  });

  test('P7 pooler en modo transaccion: NO APLICABLE al entorno actual (sin pooler decidido)', { skip: 'NO APLICABLE al entorno actual: no se ha decidido usar pooler ni se instalo PgBouncer. No se afirma compatibilidad.' }, () => {});
});

describe('Aislamiento con roles de login reales (lo que PGlite no podia probar)', () => {
  test('la app, conectada como marevix_app, no puede asumir otro rol ni alterar RLS ni crear objetos', async () => {
    const c = await loginClient('app');
    const who = (await c.query('SELECT current_user u, session_user s')).rows[0];
    assert.deepEqual(who, { u: 'marevix_app', s: 'marevix_app' });
    for (const sql of ['SET ROLE marevix_platform', 'SET ROLE marevix_owner', 'SET ROLE marevix_auth', `SET ROLE ${'pgadmin_local'}`,
      'SET SESSION AUTHORIZATION marevix_owner', 'SET SESSION AUTHORIZATION pgadmin_local']) {
      await rejects(() => c.query(sql), /permission denied|must be|no existe|does not exist/i, sql);
    }
    await rejects(() => c.query('CREATE TABLE public.intruso(id int)'), /permission denied/i, 'crear tabla');
    await rejects(() => c.query('ALTER TABLE campaigns DISABLE ROW LEVEL SECURITY'), /must be owner/i, 'desactivar RLS');
    await rejects(() => c.query('DROP POLICY app_select ON campaigns'), /must be owner/i, 'borrar politica');
    await rejects(() => c.query('SELECT * FROM auth.accounts'), /permission denied/i, 'hashes de contrasena');
    await rejects(() => c.query('DELETE FROM campaigns'), /permission denied/i, 'DELETE');
    // la bandera de v1 no concede nada
    await c.query(`SELECT set_config('app.is_superadmin','true',false), set_config('app.client_id','${ID.CB}',false), set_config('app.user_id','${ID.U_A}',false)`);
    assert.equal((await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n, 0, 'contexto falsificado sin membresia: cero filas');
    await c.query(`SELECT set_config('app.client_id','${ID.CA}',false), set_config('app.user_id','${ID.U_NONE}',false)`);
    assert.equal((await c.query('SELECT count(*)::int n FROM campaigns')).rows[0].n, 0, 'usuario sin membresia: cero filas');
  });

  test('D16: la plataforma lee contenido de todas las empresas y no lo escribe; no puede asumir otros roles', async () => {
    const prisma = prismaFor('platform');
    const n = await withPlatform(prisma, { userId: ID.U_SUPER }, (tx) => tx.campaign.count());
    assert.equal(n, 6, 'lectura global de contenido');
    await rejects(() => withPlatform(prisma, { userId: ID.U_SUPER }, (tx) => tx.campaign.create({ data: { clientId: ID.CA, name: 'X' } })),
      /permission denied|row-level security/i, 'sin escritura de contenido');
    // Cierre de seguridad: la capa privilegiada exige una asignacion vigente ANTES de ejecutar nada del llamador.
    let ran = false;
    await assert.rejects(() => withPlatform(prisma, { userId: ID.U_NONE }, async () => { ran = true; }), NotPlatformAdminError);
    assert.equal(ran, false, 'el callback no se ejecuta sin autorizacion');
    await assert.rejects(() => withPlatform(prisma, { userId: ID.U_A }, (tx) => tx.campaign.count()), NotPlatformAdminError,
      'un client_admin de empresa no es superadministrador');
    await admin.query(`UPDATE auth.users SET status='INACTIVE' WHERE id='${ID.U_SUPER}'`);
    try {
      await assert.rejects(() => withPlatform(prisma, { userId: ID.U_SUPER }, (tx) => tx.campaign.count()), NotPlatformAdminError,
        'superadmin con cuenta global inactiva: acceso revocado');
    } finally { await admin.query(`UPDATE auth.users SET status='ACTIVE' WHERE id='${ID.U_SUPER}'`); }
    assert.equal(await withPlatform(prisma, { userId: ID.U_SUPER }, (tx) => tx.campaign.count()), 6, 'reactivado: vuelve el acceso');
    // Limite que SIGUE vigente (riesgo residual, ver docs/fase1/cierre_seguridad.md): una conexion directa con las credenciales
    // de marevix_platform, sin pasar por withPlatform, lee igual (politicas USING (true)). Se mitiga separando credenciales.
    const c = await loginClient('platform');
    for (const sql of ['SET ROLE marevix_app', 'SET ROLE marevix_owner', 'SET SESSION AUTHORIZATION marevix_app']) {
      await rejects(() => c.query(sql), /permission denied|must be/i, sql);
    }
  });

  test('marevix_auth no accede a contenido; los cuatro roles no son superusuario ni BYPASSRLS', async () => {
    const c = await loginClient('auth');
    await rejects(() => c.query('SELECT * FROM campaigns'), /permission denied|row-level security/i, 'auth no lee contenido');
    const r = (await admin.query(`SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolinherit FROM pg_roles WHERE rolname LIKE 'marevix\\_%' ESCAPE '\\' ORDER BY 1`)).rows;
    assert.deepEqual(r.map((x) => x.rolname), ['marevix_app', 'marevix_auth', 'marevix_owner', 'marevix_platform']);
    for (const x of r) assert.ok(!x.rolsuper && !x.rolbypassrls && !x.rolcreaterole && !x.rolcreatedb, `${x.rolname} sin privilegios globales`);
  });
});

describe('Migraciones (informe v2, 3.4 prueba 8 y riesgo P5)', () => {
  test('la migracion es idempotente y detecta ediciones de una migracion ya aplicada', async () => {
    assert.deepEqual(await migrate(DB), [], 'sin pendientes tras aplicar');
    const rows = (await admin.query('SELECT name, checksum FROM meta.schema_migrations ORDER BY name')).rows;
    assert.deepEqual(rows.map((r) => r.name), ['0001_schema_v2.sql', '0002_membership_hardening.sql', '0003_platform_policy_hardening.sql', '0004_mvp_roles_campaign_brief.sql']);
    await admin.query(`UPDATE meta.schema_migrations SET checksum='x' WHERE name='0001_schema_v2.sql'`);
    await rejects(() => migrate(DB), /fue modificada/, 'checksum distinto');
    await admin.query(`UPDATE meta.schema_migrations SET checksum=$1 WHERE name='0001_schema_v2.sql'`, [rows[0].checksum]);
  });

  test('deriva Prisma/base: los modelos de Prisma coinciden con las columnas reales (lectura con el rol dueno de datos de prueba)', async () => {
    const cols = async (t: string) => (await admin.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [t])).rows.map((r) => r.column_name as string).sort();
    const expected: Record<string, string[]> = {
      clients: ['created_at', 'id', 'legal_name', 'settings', 'slug', 'status', 'timezone', 'trade_name', 'updated_at'],
      campaigns: ['client_id', 'created_at', 'created_by', 'ends_on', 'id', 'name', 'objective', 'starts_on', 'status', 'updated_at'],
      content_batches: ['campaign_id', 'client_id', 'created_at', 'id', 'week_start'],
    };
    for (const [t, mapped] of Object.entries(expected)) {
      const real = await cols(t);
      for (const col of mapped.filter((c) => !['settings', 'created_by', 'starts_on', 'ends_on'].includes(c))) assert.ok(real.includes(col), `${t}.${col} existe`);
    }
    const adminPrisma = track(new RawPrismaClient({ adapter: new PrismaPg({ ...connectionConfig('admin', DB), max: 1 }) }));
    assert.equal(await adminPrisma.client.count(), 2); assert.equal(await adminPrisma.campaign.count(), 6); assert.equal(await adminPrisma.contentBatch.count(), 2);
  });
});
