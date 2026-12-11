// MAREVIX Fase 1: las 60 pruebas de integridad y aislamiento de la Fase 0, REPETIDAS sobre una base
// PostgreSQL real y local, con el esquema producido por las migraciones (rol marevix_owner).
// Cuerpo de las pruebas: identico al de docs/fase0/MAREVIX_Fase0_pruebas_esquema.mjs. Cambios solo en la
// preparacion (base real en lugar de PGlite) y en la salida. Base desechable marevix_test_*; no toca marevix_dev.
import pg from 'pg';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectionConfig, loadLocalEnv } from '../src/env.ts';
import { dropDatabase, ensureDatabase, ensureRoles } from '../scripts/bootstrap.ts';
import { migrate } from '../scripts/migrate.ts';

const here = dirname(fileURLToPath(import.meta.url));
loadLocalEnv();
const DBNAME = `marevix_test_schema60_${Date.now()}`;
await ensureRoles();
await ensureDatabase(DBNAME);
const applied = await migrate(DBNAME);                       // esquema generado por la migracion, como dueno
const client = new pg.Client(connectionConfig('admin', DBNAME));   // superusuario local del banco desechable
await client.connect();
const pgVersion = (await client.query('SHOW server_version')).rows[0].server_version;
const db = {
  exec: (sql) => client.query(sql),
  // pg expone rowCount; PGlite lo llamaba affectedRows (las aserciones de las pruebas no cambian)
  query: async (sql, params = []) => { const r = await client.query(sql, params); return { rows: r.rows, affectedRows: r.rowCount ?? 0 }; },
};



const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ID = {
  R_SUPER: u(1), R_CADMIN: u(2), R_EDITOR: u(3), R_APPROVER: u(4), R_VIEWER: u(5),
  CA: u(10), CB: u(11),
  U_ADMIN_A: u(20), U_EDITOR_A: u(21), U_APPROVER_A: u(22), U_ADMIN_B: u(23),
  U_MULTI: u(24), U_OUT: u(25), U_SUPER: u(26),
  CAMP_A: u(30), CAMP_B: u(31), BATCH_A: u(32), BATCH_B: u(33), ITEM_A: u(34), ITEM_B: u(35),
  AD_A_IG: u(36), AD_A_FB: u(37), AD_B_IG: u(38),
  V_A_IG1: u(40), V_A_FB1: u(41), V_B_IG1: u(42),
};
const TENANT_TABLES = ['campaigns', 'content_batches', 'content_items', 'channel_adaptations',
  'adaptation_versions', 'approvals', 'publications', 'change_requests', 'change_request_targets',
  'audit_logs'];
const NON_TENANT_TABLES = ['auth.accounts', 'auth.sessions', 'auth.verifications', 'auth.users',
  'channels', 'clients', 'memberships', 'permissions', 'platform_assignments', 'review_transitions',
  'role_permissions', 'roles'];

const results = [];
async function test(id, desc, fn) {
  try { await fn(); results.push({ id, desc, ok: true }); }
  catch (e) { results.push({ id, desc, ok: false, error: String(e.message ?? e).split('\n')[0] }); }
}
async function expectError(fn, re) {
  let inTxn = true;
  try { await db.exec('SAVEPOINT ex'); } catch { inTxn = false; }
  let err = null;
  try { await fn(); } catch (e) { err = e; }
  if (inTxn) { try { await db.exec(err ? 'ROLLBACK TO ex' : 'RELEASE ex'); } catch {} }
  if (!err) throw new Error(`se esperaba un error /${re}/ y no ocurrio`);
  if (!re.test(err.message)) throw new Error(`error distinto al esperado /${re}/: ${err.message.split('\n')[0]}`);
}
function eq(a, b, msg) { if (String(a) !== String(b)) throw new Error(`${msg ?? 'valor'}: esperado ${b}, obtenido ${a}`); }

// Desactiva los disparadores de usuario de una tabla para probar SOLO la capa declarativa (FK/CHECK).
// Las claves foraneas son disparadores internos y siguen activas. Solo dentro de transacciones que se revierten.
async function withoutTriggers(table, fn) {
  await db.exec(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
  try { await fn(); } finally { await db.exec(`ALTER TABLE ${table} ENABLE TRIGGER USER`); }
}

// Ejecuta fn dentro de una transaccion con rol y contexto; por defecto se revierte.
async function inTx({ role, client, user, commit = false }, fn) {
  await db.exec('BEGIN');
  try {
    if (role) await db.exec(`SET LOCAL ROLE ${role}`);
    if (client !== undefined) await db.query(`SELECT set_config('app.client_id', $1, true)`, [client]);
    if (user !== undefined) await db.query(`SELECT set_config('app.user_id', $1, true)`, [user]);
    const r = await fn();
    await db.exec(commit ? 'COMMIT' : 'ROLLBACK');
    return r;
  } catch (e) { try { await db.exec('ROLLBACK'); } catch {} throw e; }
}
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const count = async (sql, p = []) => Number((await q(sql, p))[0].n);
const asOwnerSuper = (fn) => inTx({}, fn);                       // superusuario del banco desechable (siembra y fixtures)
const asApp = (client, user, fn, commit = false) => inTx({ role: 'marevix_app', client, user, commit }, fn);
const asPlatform = (user, fn) => inTx({ role: 'marevix_platform', client: '', user }, fn);

// ---------------------------------------------------------------- preparacion
// (roles, base y esquema ya creados arriba por bootstrap + migrate; se siembran los datos de prueba)

await db.exec(`
DELETE FROM roles; INSERT INTO roles(id,key,name,scope) VALUES
 ('${ID.R_SUPER}','superadmin','Superadministrador','PLATFORM'),
 ('${ID.R_CADMIN}','client_admin','Administrador de cliente','CLIENT'),
 ('${ID.R_EDITOR}','editor','Editor','CLIENT'),
 ('${ID.R_APPROVER}','approver','Aprobador','CLIENT'),
 ('${ID.R_VIEWER}','viewer','Visualizador','CLIENT');
INSERT INTO channels VALUES ('INSTAGRAM','Instagram'),('FACEBOOK','Facebook'),('LINKEDIN','LinkedIn');
INSERT INTO clients(id,slug,trade_name,legal_name) VALUES
 ('${ID.CA}','ecolia','ECOLIA','ECOLIA (ficticio)'),('${ID.CB}','demo-b','Demo B','Demo B (ficticio)');
INSERT INTO auth.users(id,email,name) VALUES
 ('${ID.U_ADMIN_A}','admin.a@ejemplo.test','Admin A'),('${ID.U_EDITOR_A}','editor.a@ejemplo.test','Editor A'),
 ('${ID.U_APPROVER_A}','aprobador.a@ejemplo.test','Aprobador A'),('${ID.U_ADMIN_B}','admin.b@ejemplo.test','Admin B'),
 ('${ID.U_MULTI}','multi@ejemplo.test','Multi'),('${ID.U_OUT}','fuera@ejemplo.test','Sin empresa'),
 ('${ID.U_SUPER}','super@ejemplo.test','Superadmin');
INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.U_SUPER}','${ID.R_SUPER}');
INSERT INTO memberships(user_id,client_id,role_id) VALUES
 ('${ID.U_ADMIN_A}','${ID.CA}','${ID.R_CADMIN}'),('${ID.U_EDITOR_A}','${ID.CA}','${ID.R_EDITOR}'),
 ('${ID.U_APPROVER_A}','${ID.CA}','${ID.R_APPROVER}'),('${ID.U_ADMIN_B}','${ID.CB}','${ID.R_CADMIN}'),
 ('${ID.U_MULTI}','${ID.CA}','${ID.R_VIEWER}'),('${ID.U_MULTI}','${ID.CB}','${ID.R_EDITOR}');
INSERT INTO campaigns(id,client_id,name) VALUES ('${ID.CAMP_A}','${ID.CA}','Campana A'),('${ID.CAMP_B}','${ID.CB}','Campana B');
INSERT INTO content_batches(id,client_id,campaign_id,week_start) VALUES
 ('${ID.BATCH_A}','${ID.CA}','${ID.CAMP_A}','2026-12-14'),('${ID.BATCH_B}','${ID.CB}','${ID.CAMP_B}','2026-12-14');
INSERT INTO content_items(id,client_id,batch_id,batch_week_start,publish_date,title) VALUES
 ('${ID.ITEM_A}','${ID.CA}','${ID.BATCH_A}','2026-12-14','2026-12-14','Idea A'),
 ('${ID.ITEM_B}','${ID.CB}','${ID.BATCH_B}','2026-12-14','2026-12-14','Idea B');
INSERT INTO channel_adaptations(id,client_id,batch_id,item_id,channel_code) VALUES
 ('${ID.AD_A_IG}','${ID.CA}','${ID.BATCH_A}','${ID.ITEM_A}','INSTAGRAM'),
 ('${ID.AD_A_FB}','${ID.CA}','${ID.BATCH_A}','${ID.ITEM_A}','FACEBOOK'),
 ('${ID.AD_B_IG}','${ID.CB}','${ID.BATCH_B}','${ID.ITEM_B}','INSTAGRAM');
INSERT INTO adaptation_versions(id,client_id,adaptation_id,version_no,created_by,created_by_kind,copy_text) VALUES
 ('${ID.V_A_IG1}','${ID.CA}','${ID.AD_A_IG}',1,'${ID.U_EDITOR_A}','USER','copy A ig'),
 ('${ID.V_A_FB1}','${ID.CA}','${ID.AD_A_FB}',1,'${ID.U_EDITOR_A}','USER','copy A fb'),
 ('${ID.V_B_IG1}','${ID.CB}','${ID.AD_B_IG}',1,'${ID.U_ADMIN_B}','USER','copy B ig');
UPDATE channel_adaptations SET current_version_id='${ID.V_A_IG1}' WHERE id='${ID.AD_A_IG}';
UPDATE channel_adaptations SET current_version_id='${ID.V_A_FB1}' WHERE id='${ID.AD_A_FB}';
UPDATE channel_adaptations SET current_version_id='${ID.V_B_IG1}' WHERE id='${ID.AD_B_IG}';
INSERT INTO audit_logs(client_id,actor_user_id,action,entity_type) VALUES
 ('${ID.CA}','${ID.U_ADMIN_A}','seed','campaign'),('${ID.CB}','${ID.U_ADMIN_B}','seed','campaign'),(NULL,'${ID.U_SUPER}','seed','client');
`);

// Fixture: adaptacion nueva (dentro de una transaccion que se revierte)
let fx = 0;
async function fixture() {
  fx += 1;
  const week = new Date(Date.UTC(2027, 0, 4 + 7 * fx)).toISOString().slice(0, 10); // lunes
  const b = u(1000 + fx * 10), i = u(1001 + fx * 10), a = u(1002 + fx * 10), v1 = u(1003 + fx * 10);
  await db.exec(`
   INSERT INTO content_batches(id,client_id,campaign_id,week_start) VALUES ('${b}','${ID.CA}','${ID.CAMP_A}','${week}');
   INSERT INTO content_items(id,client_id,batch_id,batch_week_start,publish_date,title) VALUES ('${i}','${ID.CA}','${b}','${week}','${week}','fx');
   INSERT INTO channel_adaptations(id,client_id,batch_id,item_id,channel_code) VALUES ('${a}','${ID.CA}','${b}','${i}','INSTAGRAM');
   INSERT INTO adaptation_versions(id,client_id,adaptation_id,version_no,created_by,copy_text) VALUES ('${v1}','${ID.CA}','${a}',1,'${ID.U_EDITOR_A}','v1');
   UPDATE channel_adaptations SET current_version_id='${v1}' WHERE id='${a}';`);
  return { b, i, a, v1, week, n: fx };
}
const newVersion = (f, no, id, author = ID.U_EDITOR_A) => db.exec(
  `INSERT INTO adaptation_versions(id,client_id,adaptation_id,version_no,created_by,copy_text) VALUES ('${id}','${ID.CA}','${f.a}',${no},'${author}','v${no}')`);
const setStatus = (f, st, ver) => db.exec(
  `UPDATE channel_adaptations SET review_status='${st}'${ver ? `, current_version_id='${ver}'` : ''} WHERE id='${f.a}'`);
const approve = (f, ver, by = ID.U_APPROVER_A) => db.exec(
  `INSERT INTO approvals(client_id,adaptation_id,version_id,approved_by) VALUES ('${ID.CA}','${f.a}','${ver}','${by}')`);
const itemCR = (f, ver, id = null) => db.exec(
  `INSERT INTO change_requests(${id ? 'id,' : ''}client_id,batch_id,type,item_adaptation_id,item_version_id,requested_by,notes)
   VALUES (${id ? `'${id}',` : ''}'${ID.CA}','${f.b}','ITEM','${f.a}','${ver}','${ID.U_APPROVER_A}','cambiar imagen')`);

// ================================================================ INTEGRIDAD
await test('I01', 'lote: week_start debe ser lunes', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO content_batches(client_id,campaign_id,week_start) VALUES ('${ID.CA}','${ID.CAMP_A}','2026-12-15')`), /check constraint/)));
await test('I02', 'lote: un solo lote por campana y semana', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO content_batches(client_id,campaign_id,week_start) VALUES ('${ID.CA}','${ID.CAMP_A}','2026-12-14')`), /unique/)));
await test('I03', 'pieza diaria: fecha fuera de la semana del lote falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO content_items(client_id,batch_id,batch_week_start,publish_date,title) VALUES ('${ID.CA}','${ID.BATCH_A}','2026-12-14','2026-12-21','x')`), /check constraint/)));
await test('I04', 'pieza diaria: una sola por dia y lote', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO content_items(client_id,batch_id,batch_week_start,publish_date,title) VALUES ('${ID.CA}','${ID.BATCH_A}','2026-12-14','2026-12-14','otra')`), /unique/)));
await test('I05', 'adaptacion: una por pieza y canal', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO channel_adaptations(client_id,batch_id,item_id,channel_code) VALUES ('${ID.CA}','${ID.BATCH_A}','${ID.ITEM_A}','INSTAGRAM')`), /unique/)));
await test('I06', 'adaptacion con client_id distinto al de su pieza falla (FK compuesta)', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO channel_adaptations(client_id,batch_id,item_id,channel_code) VALUES ('${ID.CB}','${ID.BATCH_A}','${ID.ITEM_A}','LINKEDIN')`), /foreign key/)));
await test('I07', 'adaptacion con lote distinto al de su pieza falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO channel_adaptations(client_id,batch_id,item_id,channel_code) VALUES ('${ID.CA}','${ID.BATCH_B}','${ID.ITEM_A}','LINKEDIN')`), /foreign key/)));
await test('I08', 'version con client_id distinto al de su adaptacion falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO adaptation_versions(client_id,adaptation_id,version_no,created_by) VALUES ('${ID.CB}','${ID.AD_A_IG}',9,'${ID.U_EDITOR_A}')`), /foreign key/)));
await test('I09', 'current_version_id de OTRA adaptacion falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `UPDATE channel_adaptations SET current_version_id='${ID.V_A_FB1}' WHERE id='${ID.AD_A_IG}'`), /foreign key/)));
await test('I10', 'version: autor USER exige created_by', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO adaptation_versions(client_id,adaptation_id,version_no,created_by_kind) VALUES ('${ID.CA}','${ID.AD_A_IG}',8,'USER')`), /check constraint/)));
const itemCRsql = (ver) => `INSERT INTO change_requests(client_id,batch_id,type,item_adaptation_id,item_version_id,requested_by,notes) VALUES ('${ID.CA}','${ID.BATCH_A}','ITEM','${ID.AD_A_IG}',${ver},'${ID.U_APPROVER_A}','x')`;
await test('I11', 'solicitud ITEM sin version falla (con disparador y solo con CHECK)', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(itemCRsql('NULL')), /version actual|check constraint/);
  await withoutTriggers('change_requests', () => expectError(() => db.exec(itemCRsql('NULL')), /check constraint/));
}));
await test('I12', 'AJUSTE 2: solicitud ITEM con version de OTRA adaptacion falla en ambas capas', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(itemCRsql(`'${ID.V_A_FB1}'`)), /version actual/);
  await withoutTriggers('change_requests', () => expectError(() => db.exec(itemCRsql(`'${ID.V_A_FB1}'`)), /foreign key/));
}));
await test('I13', 'AJUSTE 2: solicitud ITEM con version de OTRO cliente falla en ambas capas', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(itemCRsql(`'${ID.V_B_IG1}'`)), /version actual/);
  await withoutTriggers('change_requests', () => expectError(() => db.exec(itemCRsql(`'${ID.V_B_IG1}'`)), /foreign key/));
}));
await test('I14', 'AJUSTE 2: solicitud ITEM sobre version NO vigente falla', () => asOwnerSuper(async () => {
  const f = await fixture(); const v2 = u(5000); await newVersion(f, 2, v2); await setStatus(f, 'PENDING_REVIEW', v2);
  await expectError(() => itemCR(f, f.v1), /version actual/);
}));
await test('I15', 'AJUSTE 2: solicitud ITEM sobre version vigente funciona y queda atada a ella', () => asOwnerSuper(async () => {
  const f = await fixture(); await itemCR(f, f.v1);
  const r = await q(`SELECT item_adaptation_id a, item_version_id v FROM change_requests WHERE batch_id='${f.b}'`);
  eq(r[0].a, f.a); eq(r[0].v, f.v1);
}));
await test('I16', 'solicitud ITEM con lote distinto al de la adaptacion falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO change_requests(client_id,batch_id,type,item_adaptation_id,item_version_id,requested_by,notes) VALUES ('${ID.CA}','${ID.BATCH_B}','ITEM','${ID.AD_A_IG}','${ID.V_A_IG1}','${ID.U_APPROVER_A}','x')`), /foreign key|version actual/)));
await test('I17', 'solicitud BATCH con campos de ITEM falla; ITEM sin ellos falla', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(`INSERT INTO change_requests(client_id,batch_id,type,item_adaptation_id,item_version_id,requested_by,notes) VALUES ('${ID.CA}','${ID.BATCH_A}','BATCH','${ID.AD_A_IG}','${ID.V_A_IG1}','${ID.U_APPROVER_A}','x')`), /check constraint/);
  await expectError(() => db.exec(`INSERT INTO change_requests(client_id,batch_id,type,requested_by,notes) VALUES ('${ID.CA}','${ID.BATCH_A}','ITEM','${ID.U_APPROVER_A}','x')`), /check constraint/);
}));
await test('I18', 'solicitud con observaciones en blanco falla', () => asOwnerSuper(() => expectError(() => db.exec(
  `INSERT INTO change_requests(client_id,batch_id,type,requested_by,notes) VALUES ('${ID.CA}','${ID.BATCH_A}','BATCH','${ID.U_APPROVER_A}','   ')`), /check constraint/)));
await test('I19', 'lote: objetivos solo para solicitudes BATCH, de ese lote y version vigente', () => asOwnerSuper(async () => {
  const f = await fixture(); const bid = u(6000), iid = u(6001);
  await db.exec(`INSERT INTO change_requests(id,client_id,batch_id,type,requested_by,notes) VALUES ('${bid}','${ID.CA}','${f.b}','BATCH','${ID.U_APPROVER_A}','tono mas calido')`);
  await db.exec(`INSERT INTO change_request_targets(request_id,client_id,batch_id,adaptation_id,version_id) VALUES ('${bid}','${ID.CA}','${f.b}','${f.a}','${f.v1}')`);   // valido
  await itemCR(f, f.v1, iid);
  await expectError(() => db.exec(`INSERT INTO change_request_targets(request_id,client_id,batch_id,adaptation_id,version_id) VALUES ('${iid}','${ID.CA}','${f.b}','${f.a}','${f.v1}')`), /foreign key/);                // a solicitud ITEM
  await expectError(() => db.exec(`INSERT INTO change_request_targets(request_id,client_id,batch_id,adaptation_id,version_id) VALUES ('${bid}','${ID.CA}','${f.b}','${ID.AD_A_FB}','${ID.V_A_FB1}')`), /foreign key/);   // adaptacion de otro lote
}));
await test('I20', 'membresia con rol de PLATAFORMA falla; asignacion de plataforma con rol de CLIENTE falla', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(`INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.U_OUT}','${ID.CA}','${ID.R_SUPER}')`), /foreign key/);
  await expectError(() => db.exec(`INSERT INTO platform_assignments(user_id,role_id) VALUES ('${ID.U_OUT}','${ID.R_EDITOR}')`), /foreign key/);
}));
await test('I21', 'maquina de estados: nace PENDING; saltos invalidos fallan', () => asOwnerSuper(async () => {
  const f = await fixture();
  await expectError(() => db.exec(`INSERT INTO channel_adaptations(client_id,batch_id,item_id,channel_code,review_status) VALUES ('${ID.CA}','${f.b}','${f.i}','FACEBOOK','APPROVED')`), /nace en PENDING_REVIEW/);
  await expectError(() => setStatus(f, 'IN_CORRECTION'), /transicion no permitida/);
  await expectError(() => setStatus(f, 'POST_CORRECTION_REVIEW'), /transicion no permitida/);
}));
await test('I22', 'APPROVED exige aprobacion de la version actual', () => asOwnerSuper(async () => {
  const f = await fixture();
  await expectError(() => setStatus(f, 'APPROVED'), /exige una aprobacion/);
}));
await test('I23', 'CHANGES_REQUESTED exige solicitud abierta sobre la version actual', () => asOwnerSuper(async () => {
  const f = await fixture();
  await expectError(() => setStatus(f, 'CHANGES_REQUESTED'), /solicitud abierta/);
  await itemCR(f, f.v1); await setStatus(f, 'CHANGES_REQUESTED');
}));
await test('I24', 'D10: el autor de la version no puede aprobarla', () => asOwnerSuper(async () => {
  const f = await fixture();
  await expectError(() => approve(f, f.v1, ID.U_EDITOR_A), /autor/);
  await approve(f, f.v1, ID.U_APPROVER_A);
}));
await test('I25', 'aprobar una version que no es la actual falla', () => asOwnerSuper(async () => {
  const f = await fixture(); const v2 = u(5100); await newVersion(f, 2, v2); await setStatus(f, 'PENDING_REVIEW', v2);
  await expectError(() => approve(f, f.v1), /version actual/);
}));
await test('I26', 'no se aprueba fuera de estados de revision', () => asOwnerSuper(async () => {
  const f = await fixture(); await itemCR(f, f.v1); await setStatus(f, 'CHANGES_REQUESTED');
  await expectError(() => approve(f, f.v1), /no se puede aprobar/);
}));
await test('I27', 'correccion: POST_CORRECTION_REVIEW exige version nueva', () => asOwnerSuper(async () => {
  const f = await fixture(); await itemCR(f, f.v1); await setStatus(f, 'CHANGES_REQUESTED'); await setStatus(f, 'IN_CORRECTION');
  await expectError(() => setStatus(f, 'POST_CORRECTION_REVIEW'), /version nueva/);
  const v2 = u(5200); await newVersion(f, 2, v2); await setStatus(f, 'POST_CORRECTION_REVIEW', v2);
}));
await test('I28', 'una aprobacion no se traslada: version nueva sobre APPROVED exige salir de APPROVED', () => asOwnerSuper(async () => {
  const f = await fixture(); await approve(f, f.v1); await setStatus(f, 'APPROVED');
  const v2 = u(5300); await newVersion(f, 2, v2);
  await expectError(() => db.exec(`UPDATE channel_adaptations SET current_version_id='${v2}' WHERE id='${f.a}'`), /version solo cambia/);
  await expectError(() => setStatus(f, 'PENDING_REVIEW'), /version nueva/);
  await setStatus(f, 'PENDING_REVIEW', v2);
  eq(await count(`SELECT count(*) n FROM approvals WHERE adaptation_id='${f.a}' AND version_id='${f.v1}'`), 1, 'la aprobacion historica se conserva');
  await expectError(() => setStatus(f, 'APPROVED'), /exige una aprobacion/);   // la de v1 no vale para v2
}));
await test('I29', 'versiones, aprobaciones y auditoria son inmutables (aun para el dueno)', () => asOwnerSuper(async () => {
  const f = await fixture(); await approve(f, f.v1);
  for (const sql of [
    `UPDATE adaptation_versions SET copy_text='x' WHERE id='${f.v1}'`, `DELETE FROM adaptation_versions WHERE id='${f.v1}'`,
    `UPDATE approvals SET notes='x' WHERE adaptation_id='${f.a}'`, `DELETE FROM approvals WHERE adaptation_id='${f.a}'`,
    `UPDATE audit_logs SET action='x'`, `DELETE FROM audit_logs`]) {
    await db.exec('SAVEPOINT s'); await expectError(() => db.exec(sql), /solo anexar/); await db.exec('ROLLBACK TO s');
  }
}));
await test('I30', 'AJUSTE 4: APPROVED y PUBLISHED son hechos distintos; el estado de revision no tiene PUBLISHED', () => asOwnerSuper(async () => {
  await expectError(() => db.exec(`SELECT 'PUBLISHED'::review_status`), /invalid input value/);
  const f = await fixture(); await approve(f, f.v1); await setStatus(f, 'APPROVED');
  let r = (await q(`SELECT adaptations_approved a, adaptations_published p, batch_status s FROM content_batch_status WHERE batch_id='${f.b}'`))[0];
  eq(r.a, '1'); eq(r.p, '0'); eq(r.s, 'APPROVED');                     // aprobado, NO publicado
  const ap = (await q(`SELECT id FROM approvals WHERE adaptation_id='${f.a}'`))[0].id;
  await db.exec(`INSERT INTO publications(client_id,adaptation_id,version_id,approval_id,scheduled_for) VALUES ('${ID.CA}','${f.a}','${f.v1}','${ap}','2027-02-01T10:00:00-05')`);
  r = (await q(`SELECT adaptations_published p FROM content_batch_status WHERE batch_id='${f.b}'`))[0];
  eq(r.p, '0', 'programada no cuenta como publicada');
  await db.exec(`UPDATE publications SET status='PUBLISHED', published_at=now() WHERE adaptation_id='${f.a}'`);
  r = (await q(`SELECT adaptations_published p FROM content_batch_status WHERE batch_id='${f.b}'`))[0];
  eq(r.p, '1');
}));
await test('I31', 'AJUSTE 4: no se publica sin aprobacion ni una version distinta de la aprobada (dos capas)', () => asOwnerSuper(async () => {
  const f = await fixture();
  const pub = (ver, ap) => `INSERT INTO publications(client_id,adaptation_id,version_id,approval_id,scheduled_for) VALUES ('${ID.CA}','${f.a}','${ver}','${ap}',now())`;
  await expectError(() => db.exec(pub(f.v1, u(9999))), /solo se publica/);                       // sin estar APPROVED
  await withoutTriggers('publications', () => expectError(() => db.exec(pub(f.v1, u(9999))), /foreign key/));   // aprobacion inexistente
  await approve(f, f.v1); await setStatus(f, 'APPROVED');
  const ap = (await q(`SELECT id FROM approvals WHERE adaptation_id='${f.a}'`))[0].id;
  const v2 = u(5400); await newVersion(f, 2, v2);
  await expectError(() => db.exec(pub(v2, ap)), /solo se publica/);
  await withoutTriggers('publications', () => expectError(() => db.exec(pub(v2, ap)), /foreign key/));   // la aprobacion de v1 no cubre v2
  await db.exec(pub(f.v1, ap));
}));
await test('I32', 'no se publica una version aprobada que ya fue reemplazada', () => asOwnerSuper(async () => {
  const f = await fixture(); await approve(f, f.v1); await setStatus(f, 'APPROVED');
  const ap = (await q(`SELECT id FROM approvals WHERE adaptation_id='${f.a}'`))[0].id;
  const v2 = u(5500); await newVersion(f, 2, v2); await setStatus(f, 'PENDING_REVIEW', v2);
  await expectError(() => db.exec(`INSERT INTO publications(client_id,adaptation_id,version_id,approval_id,scheduled_for) VALUES ('${ID.CA}','${f.a}','${f.v1}','${ap}',now())`), /APPROVED/);
}));
await test('I33', 'con publicacion activa, la version aprobada no vuelve a CHANGES_REQUESTED; sin ella, si', () => asOwnerSuper(async () => {
  const f = await fixture(); await approve(f, f.v1); await setStatus(f, 'APPROVED');
  const ap = (await q(`SELECT id FROM approvals WHERE adaptation_id='${f.a}'`))[0].id;
  await itemCR(f, f.v1);
  await db.exec(`INSERT INTO publications(client_id,adaptation_id,version_id,approval_id,scheduled_for) VALUES ('${ID.CA}','${f.a}','${f.v1}','${ap}',now())`);
  await expectError(() => setStatus(f, 'CHANGES_REQUESTED'), /publicacion activa/);
  await db.exec(`UPDATE publications SET status='CANCELLED' WHERE adaptation_id='${f.a}'`);
  await setStatus(f, 'CHANGES_REQUESTED');
}));
await test('I34', 'solicitud resuelta exige fecha de resolucion', () => asOwnerSuper(async () => {
  const f = await fixture(); await itemCR(f, f.v1);
  await expectError(() => db.exec(`UPDATE change_requests SET status='RESOLVED' WHERE batch_id='${f.b}'`), /check constraint/);
}));
await test('I35', 'estado del lote se deriva de las adaptaciones', () => asOwnerSuper(async () => {
  const f = await fixture();
  const st = async () => (await q(`SELECT batch_status s FROM content_batch_status WHERE batch_id='${f.b}'`))[0].s;
  eq(await st(), 'IN_REVIEW');
  await itemCR(f, f.v1); await setStatus(f, 'CHANGES_REQUESTED'); eq(await st(), 'CHANGES_PENDING');
  await setStatus(f, 'IN_CORRECTION'); eq(await st(), 'CHANGES_PENDING');
  const v2 = u(5600); await newVersion(f, 2, v2); await setStatus(f, 'POST_CORRECTION_REVIEW', v2); eq(await st(), 'IN_REVIEW');
  await approve(f, v2); await setStatus(f, 'APPROVED'); eq(await st(), 'APPROVED');
}));

// ================================================================ AISLAMIENTO
await test('A01', 'roles de la aplicacion: ninguno superusuario ni BYPASSRLS', async () => {
  const r = await q(`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname LIKE 'marevix_%'`);
  eq(r.length, 4, 'roles'); for (const x of r) if (x.rolsuper || x.rolbypassrls) throw new Error(`${x.rolname} es superusuario o BYPASSRLS`);
});
await test('A02', 'AJUSTE 1: toda tabla con client_id tiene RLS activa, FORCE y politicas de SELECT e INSERT', async () => {
  const withClient = (await q(`SELECT c.table_schema||'.'||c.table_name t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema=c.table_schema AND t.table_name=c.table_name AND t.table_type='BASE TABLE' WHERE c.column_name='client_id' AND c.table_schema IN ('public','auth')`)).map((x) => x.t.replace('public.', ''));
  const expected = [...TENANT_TABLES, 'clients'].filter((t) => t !== 'clients');
  for (const t of expected) if (!withClient.includes(t)) throw new Error(`falta client_id en ${t}`);
  for (const t of withClient) if (!TENANT_TABLES.includes(t) && t !== 'memberships') throw new Error(`tabla con client_id sin cubrir en la prueba: ${t}`);
  for (const t of [...withClient, 'clients', 'platform_assignments', 'auth.users']) {
    const [s, n] = t.includes('.') ? t.split('.') : ['public', t];
    const c = (await q(`SELECT c.relrowsecurity r, c.relforcerowsecurity f FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname=$2`, [s, n]))[0];
    if (!c.r || !c.f) throw new Error(`${t}: RLS ${c.r} FORCE ${c.f}`);
    const pol = await q(`SELECT cmd FROM pg_policies WHERE schemaname=$1 AND tablename=$2 AND 'marevix_app' = ANY(roles::text[])`, [s, n]);
    const cmds = pol.map((p) => p.cmd);
    // Cierre de seguridad (migracion 0002): memberships ya no tiene politica ni privilegio INSERT para la app.
    if (!cmds.includes('SELECT') || (!cmds.includes('INSERT') && !['clients', 'platform_assignments', 'auth.users', 'memberships'].includes(t))) throw new Error(`${t}: politicas ${cmds}`);
  }
});
await test('A03', 'AJUSTE 1: ninguna tabla nueva queda fuera del inventario (lista cerrada de tablas sin client_id)', async () => {
  const all = (await q(`SELECT table_schema||'.'||table_name t FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema IN ('public','auth')`)).map((x) => x.t.replace('public.', ''));
  const known = new Set([...TENANT_TABLES, ...NON_TENANT_TABLES]);
  for (const t of all) if (!known.has(t)) throw new Error(`tabla no inventariada: ${t}`);
});
await test('A04', 'sin contexto de empresa, la app no ve ninguna fila de contenido (falla cerrada)', async () => {
  for (const t of TENANT_TABLES) {
    const total = await count(`SELECT count(*) n FROM ${t}`);
    const seen = await asApp(undefined, undefined, () => count(`SELECT count(*) n FROM ${t}`));
    if (total === 0) continue; eq(seen, 0, `${t} sin contexto`);
  }
  eq(await asApp(undefined, ID.U_ADMIN_A, () => count(`SELECT count(*) n FROM campaigns`)), 0, 'solo user_id, sin empresa');
});
await test('A05', 'con empresa A: ve exactamente las filas de A y ninguna de B, en todas las tablas', async () => {
  for (const t of TENANT_TABLES) {
    const expectA = await count(`SELECT count(*) n FROM ${t} WHERE client_id=$1`, [ID.CA]);
    const [seen, other] = await asApp(ID.CA, ID.U_ADMIN_A, async () => [
      await count(`SELECT count(*) n FROM ${t}`), await count(`SELECT count(*) n FROM ${t} WHERE client_id=$1`, [ID.CB])]);
    eq(seen, expectA, `${t}: filas visibles`); eq(other, 0, `${t}: filas de B visibles`);
  }
});
await test('A06', 'AJUSTE 1 (escritura): INSERT con client_id de otra empresa es rechazado por RLS', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => {
    for (const sql of [
      `INSERT INTO campaigns(client_id,name) VALUES ('${ID.CB}','x')`,
      `INSERT INTO audit_logs(client_id,action,entity_type) VALUES ('${ID.CB}','x','x')`,
      `INSERT INTO memberships(user_id,client_id,role_id) VALUES ('${ID.U_OUT}','${ID.CB}','${ID.R_VIEWER}')`]) {
      // memberships: tras la migracion 0002 la app ni siquiera tiene el privilegio INSERT (permission denied; antes RLS)
      await db.exec('SAVEPOINT s'); await expectError(() => db.exec(sql), /row-level security|permission denied/); await db.exec('ROLLBACK TO s');
    }
  });
});
await test('A07', 'AJUSTE 1 (escritura): UPDATE sobre filas de B no afecta nada; mover una fila propia a B falla', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => {
    const r = await db.query(`UPDATE campaigns SET name='hack' WHERE id=$1`, [ID.CAMP_B]); eq(r.affectedRows, 0, 'filas afectadas en B');
    await expectError(() => db.query(`UPDATE campaigns SET client_id=$1 WHERE id=$2`, [ID.CB, ID.CAMP_A]), /row-level security|foreign key/);
  });
  eq((await q(`SELECT name FROM campaigns WHERE id=$1`, [ID.CAMP_B]))[0].name, 'Campana B');
});
await test('A08', 'AJUSTE 1 (escritura): la app no puede borrar nada en ninguna tabla', async () => {
  for (const t of [...TENANT_TABLES, 'memberships', 'clients']) {
    await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`DELETE FROM ${t}`), /permission denied/); });
  }
});
await test('A09', 'tablas de solo anexar: la app no puede actualizar versiones, aprobaciones ni auditoria', async () => {
  for (const t of ['adaptation_versions', 'approvals', 'audit_logs'])
    await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`UPDATE ${t} SET client_id=client_id`), /permission denied/); });
});
await test('A10', 'conexion reutilizada: el contexto muere con la transaccion (SET LOCAL)', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => eq(await count(`SELECT count(*) n FROM campaigns`), 1), true);   // commit
  const left = (await q(`SELECT current_setting('app.client_id', true) v`))[0].v;
  if (left) throw new Error(`quedo contexto residual: ${left}`);
  eq(await asApp(undefined, undefined, () => count(`SELECT count(*) n FROM campaigns`)), 0, 'siguiente uso sin contexto');
  const b = await asApp(ID.CB, ID.U_ADMIN_B, async () => (await q(`SELECT client_id FROM campaigns`)).map((r) => r.client_id));
  eq(JSON.stringify(b), JSON.stringify([ID.CB]), 'empresa B tras A');
});
await test('A11', 'contexto falsificado: usuario sin membresia, o miembro de otra empresa, no ve ni escribe', async () => {
  for (const user of [ID.U_OUT, ID.U_ADMIN_B]) {
    eq(await asApp(ID.CA, user, () => count(`SELECT count(*) n FROM campaigns`)), 0, `lectura ${user}`);
    await asApp(ID.CA, user, async () => { await expectError(() => db.exec(`INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','x')`), /row-level security/); });
  }
});
await test('A12', 'usuario en dos empresas: cada contexto muestra solo la suya, nunca la union', async () => {
  const a = await asApp(ID.CA, ID.U_MULTI, async () => (await q(`SELECT DISTINCT client_id FROM campaigns`)).map((r) => r.client_id));
  const b = await asApp(ID.CB, ID.U_MULTI, async () => (await q(`SELECT DISTINCT client_id FROM campaigns`)).map((r) => r.client_id));
  eq(JSON.stringify(a), JSON.stringify([ID.CA])); eq(JSON.stringify(b), JSON.stringify([ID.CB]));
  const mine = await asApp(ID.CA, ID.U_MULTI, async () => (await q(`SELECT id FROM clients ORDER BY id`)).map((r) => r.id));
  eq(mine.length, 2, 'el selector de empresa lista ambas');
});
await test('A13', 'membresia desactivada o empresa inactiva: sin acceso', async () => {
  await db.exec('BEGIN');
  try {
    await db.exec(`UPDATE memberships SET status='INACTIVE' WHERE user_id='${ID.U_ADMIN_A}'`);
    await db.exec('SET LOCAL ROLE marevix_app');
    await db.query(`SELECT set_config('app.client_id',$1,true), set_config('app.user_id',$2,true)`, [ID.CA, ID.U_ADMIN_A]);
    eq(await count(`SELECT count(*) n FROM campaigns`), 0, 'membresia inactiva');
  } finally { await db.exec('ROLLBACK'); }
  await db.exec('BEGIN');
  try {
    await db.exec(`UPDATE clients SET status='INACTIVE' WHERE id='${ID.CA}'`);
    await db.exec('SET LOCAL ROLE marevix_app');
    await db.query(`SELECT set_config('app.client_id',$1,true), set_config('app.user_id',$2,true)`, [ID.CA, ID.U_ADMIN_A]);
    eq(await count(`SELECT count(*) n FROM campaigns`), 0, 'empresa inactiva');
  } finally { await db.exec('ROLLBACK'); }
});
await test('A14', 'UUID invalido en el contexto: error, no acceso', () => asApp('no-es-uuid', ID.U_ADMIN_A, async () => {
  await expectError(() => db.exec(`SELECT count(*) FROM campaigns`), /invalid input syntax for type uuid/);
}));
await test('A15', 'no existe bandera que abra el aislamiento: app.is_superadmin no concede nada', () => asApp(undefined, ID.U_ADMIN_A, async () => {
  await db.query(`SELECT set_config('app.is_superadmin','true',true)`);
  eq(await count(`SELECT count(*) n FROM campaigns`), 0);
}));
await test('A16', 'la app no ve sesiones, cuentas ni verificaciones, ni columnas de usuarios fuera de las concedidas', async () => {
  for (const t of ['auth.sessions', 'auth.accounts', 'auth.verifications'])
    await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`SELECT * FROM ${t}`), /permission denied/); });
  await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`SELECT created_at FROM auth.users`), /permission denied/); });
  await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`UPDATE auth.users SET status='INACTIVE'`), /permission denied/); });
});
await test('A17', 'usuarios visibles para la app: el propio y los miembros de la empresa activa', async () => {
  const inA = await asApp(ID.CA, ID.U_ADMIN_A, async () => (await q(`SELECT id FROM auth.users`)).map((r) => r.id).sort());
  const expected = [ID.U_ADMIN_A, ID.U_EDITOR_A, ID.U_APPROVER_A, ID.U_MULTI].sort();
  eq(JSON.stringify(inA), JSON.stringify(expected), 'usuarios de A');
  const alone = await asApp(undefined, ID.U_OUT, async () => (await q(`SELECT id FROM auth.users`)).map((r) => r.id));
  eq(JSON.stringify(alone), JSON.stringify([ID.U_OUT]), 'sin empresa solo se ve a si mismo');
});
await test('A18', 'ajustes de empresa: editable solo settings/timezone de la propia; estado y nombre no', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => {
    const r = await db.query(`UPDATE clients SET settings='{"k":1}', updated_at=now() WHERE id=$1`, [ID.CA]); eq(r.affectedRows, 1);
    const o = await db.query(`UPDATE clients SET settings='{"k":2}' WHERE id=$1`, [ID.CB]); eq(o.affectedRows, 0, 'otra empresa');
    await db.exec('SAVEPOINT s'); await expectError(() => db.exec(`UPDATE clients SET status='INACTIVE'`), /permission denied/); await db.exec('ROLLBACK TO s');
    await expectError(() => db.exec(`UPDATE clients SET trade_name='x'`), /permission denied/);
  });
});
await test('A19', 'auditoria: la app anexa solo la de su empresa; no puede registrar acciones de plataforma', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => {
    await db.exec(`INSERT INTO audit_logs(client_id,actor_user_id,action,entity_type) VALUES ('${ID.CA}','${ID.U_ADMIN_A}','x','x')`);
    await db.exec('SAVEPOINT s'); await expectError(() => db.exec(`INSERT INTO audit_logs(client_id,action,entity_type) VALUES (NULL,'x','x')`), /row-level security/);
  });
});
await test('A20', 'vista del estado del lote respeta el aislamiento (security_invoker)', async () => {
  const a = await asApp(ID.CA, ID.U_ADMIN_A, async () => (await q(`SELECT DISTINCT client_id FROM content_batch_status`)).map((r) => r.client_id));
  eq(JSON.stringify(a), JSON.stringify([ID.CA]));
  eq(await asApp(undefined, undefined, () => count(`SELECT count(*) n FROM content_batch_status`)), 0, 'sin contexto');
});
await test('A21', 'la app no puede desactivar RLS ni cambiar politicas', async () => {
  await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`ALTER TABLE campaigns DISABLE ROW LEVEL SECURITY`), /must be owner/); });
  await asApp(ID.CA, ID.U_ADMIN_A, async () => { await expectError(() => db.exec(`DROP POLICY app_select ON campaigns`), /must be owner/); });
});
await test('A22', 'FORCE RLS: el dueno de las tablas, sin politica propia, no ve filas', async () => {
  for (const t of TENANT_TABLES) {
    const seen = await inTx({ role: 'marevix_owner' }, () => count(`SELECT count(*) n FROM ${t}`));
    eq(seen, 0, `${t} como dueno`);
  }
});
await test('A23', 'plataforma: lee contenido de todas las empresas pero no lo modifica; gestiona empresas; audita', async () => {
  for (const t of ['campaigns', 'content_items', 'channel_adaptations', 'approvals']) {
    const total = await count(`SELECT count(*) n FROM ${t}`);
    eq(await asPlatform(ID.U_SUPER, () => count(`SELECT count(*) n FROM ${t}`)), total, `${t} lectura global`);
  }
  await asPlatform(ID.U_SUPER, async () => {
    await expectError(() => db.exec(`INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','x')`), /permission denied/);
    await expectError(() => db.exec(`UPDATE channel_adaptations SET updated_at=now()`), /permission denied/);
    await db.exec(`INSERT INTO audit_logs(client_id,actor_user_id,action,entity_type) VALUES (NULL,'${ID.U_SUPER}','client.update','client')`);
    const r = await db.query(`UPDATE clients SET status='ACTIVE' WHERE id=$1`, [ID.CB]); eq(r.affectedRows, 1);
  });
});
await test('A24', 'la libreria de autenticacion (marevix_auth) no accede a datos de contenido', async () => {
  for (const t of ['campaigns', 'memberships', 'clients'])
    await inTx({ role: 'marevix_auth' }, async () => { await expectError(() => db.exec(`SELECT count(*) FROM ${t}`), /permission denied/); });
  eq(await inTx({ role: 'marevix_auth' }, () => count(`SELECT count(*) n FROM auth.users`)), 7, 'usuarios para iniciar sesion');
});
await test('A25', 'flujo completo con el rol de la app y cambio de usuario (editor -> aprobador -> editor -> aprobador)', async () => {
  const b = u(7000), i = u(7001), a = u(7002), v1 = u(7003), v2 = u(7004), cr = u(7005), ap = u(7006);
  const E = ID.U_EDITOR_A, P = ID.U_APPROVER_A;
  await asApp(ID.CA, E, async () => {
    await db.exec(`INSERT INTO content_batches(id,client_id,campaign_id,week_start) VALUES ('${b}','${ID.CA}','${ID.CAMP_A}','2027-03-01');
      INSERT INTO content_items(id,client_id,batch_id,batch_week_start,publish_date,title) VALUES ('${i}','${ID.CA}','${b}','2027-03-01','2027-03-02','Dia 2');
      INSERT INTO channel_adaptations(id,client_id,batch_id,item_id,channel_code) VALUES ('${a}','${ID.CA}','${b}','${i}','INSTAGRAM');
      INSERT INTO adaptation_versions(id,client_id,adaptation_id,version_no,created_by,copy_text) VALUES ('${v1}','${ID.CA}','${a}',1,'${E}','v1');
      UPDATE channel_adaptations SET current_version_id='${v1}' WHERE id='${a}'`);
  }, true);
  await asApp(ID.CA, P, async () => {
    await db.exec(`INSERT INTO change_requests(id,client_id,batch_id,type,item_adaptation_id,item_version_id,requested_by,notes) VALUES ('${cr}','${ID.CA}','${b}','ITEM','${a}','${v1}','${P}','cambiar imagen');
      UPDATE channel_adaptations SET review_status='CHANGES_REQUESTED' WHERE id='${a}'`);
  }, true);
  await asApp(ID.CA, E, async () => {
    await db.exec(`UPDATE channel_adaptations SET review_status='IN_CORRECTION' WHERE id='${a}';
      INSERT INTO adaptation_versions(id,client_id,adaptation_id,version_no,created_by,copy_text) VALUES ('${v2}','${ID.CA}','${a}',2,'${E}','v2');
      UPDATE channel_adaptations SET review_status='POST_CORRECTION_REVIEW', current_version_id='${v2}' WHERE id='${a}';
      UPDATE change_requests SET status='RESOLVED', resolved_by='${E}', resolved_at=now(), resolution_version_id='${v2}' WHERE id='${cr}'`);
    await db.exec('SAVEPOINT s');
    await expectError(() => db.exec(`INSERT INTO approvals(client_id,adaptation_id,version_id,approved_by) VALUES ('${ID.CA}','${a}','${v2}','${E}')`), /autor/);
    await db.exec('ROLLBACK TO s');
  }, true);
  await asApp(ID.CA, P, async () => {
    await db.exec(`INSERT INTO approvals(id,client_id,adaptation_id,version_id,approved_by) VALUES ('${ap}','${ID.CA}','${a}','${v2}','${P}');
      UPDATE channel_adaptations SET review_status='APPROVED' WHERE id='${a}';
      INSERT INTO publications(client_id,adaptation_id,version_id,approval_id,scheduled_for) VALUES ('${ID.CA}','${a}','${v2}','${ap}','2027-03-02T09:00:00-05')`);
    const r = (await q(`SELECT adaptations_approved ap, adaptations_published pub, batch_status s FROM content_batch_status WHERE batch_id='${b}'`))[0];
    eq(r.ap, '1'); eq(r.pub, '0', 'aprobado y programado, no publicado'); eq(r.s, 'APPROVED');
  }, true);
  eq(await asApp(ID.CB, ID.U_ADMIN_B, () => count(`SELECT count(*) n FROM channel_adaptations WHERE id='${a}'`)), 0, 'B no ve el flujo de A');
});

// ---------------------------------------------------------------- roles de empresa en SQL (migracion 0004)
await test('A26', 'roles en SQL: el editor crea campanas con brief; el aprobador no puede crearlas', async () => {
  const c = u(7100);
  await asApp(ID.CA, ID.U_EDITOR_A, async () => {
    await db.exec(`INSERT INTO campaigns(id,client_id,name,created_by,brief) VALUES ('${c}','${ID.CA}','Con brief','${ID.U_EDITOR_A}','{"cantidadPublicaciones":3}')`);
  }, true);
  await asApp(ID.CA, ID.U_APPROVER_A, async () => {
    await expectError(() => db.exec(`INSERT INTO campaigns(client_id,name) VALUES ('${ID.CA}','No deberia')`), /row-level security/);
    eq(await count(`SELECT count(*) n FROM campaigns WHERE id='${c}'`), 1, 'el aprobador si la ve');
  }, true);
});
await test('A27', 'roles en SQL: el editor no aprueba ni pide cambios; nadie crea versiones AI con la app ordinaria ni a nombre de otro', async () => {
  const E = ID.U_EDITOR_A, P = ID.U_APPROVER_A;
  await asApp(ID.CA, E, async () => {
    await expectError(() => db.exec(`INSERT INTO approvals(client_id,adaptation_id,version_id,approved_by) VALUES ('${ID.CA}','${ID.AD_A_IG}','${ID.V_A_IG1}','${E}')`), /row-level security|autor/); // el editor es autor de V_A_IG1: el trigger puede responder antes que RLS; en ambos casos se rechaza
    await expectError(() => db.exec(`INSERT INTO adaptation_versions(client_id,adaptation_id,version_no,created_by_kind,copy_text) VALUES ('${ID.CA}','${ID.AD_A_IG}',99,'AI','texto de IA falso')`), /row-level security/);
    await expectError(() => db.exec(`INSERT INTO adaptation_versions(client_id,adaptation_id,version_no,created_by,created_by_kind,copy_text) VALUES ('${ID.CA}','${ID.AD_A_IG}',98,'${P}','USER','a nombre de otro')`), /row-level security/);
  }, true);
  await asApp(ID.CA, P, async () => {
    await expectError(() => db.exec(`INSERT INTO adaptation_versions(client_id,adaptation_id,version_no,created_by,created_by_kind,copy_text) VALUES ('${ID.CA}','${ID.AD_A_IG}',97,'${P}','USER','el aprobador no edita')`), /row-level security/);
    await expectError(() => db.exec(`INSERT INTO audit_logs(client_id,actor_user_id,action,entity_type) VALUES ('${ID.CA}','${E}','falsa','campaign')`), /row-level security/);
  }, true);
});

// ---------------------------------------------------------------- informe
const ok = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'OK   ' : 'FALLA'} ${r.id}  ${r.desc}${r.ok ? '' : `\n        -> ${r.error}`}`);
console.log(`\n${ok}/${results.length} pruebas correctas`);
const failed = results.filter((r) => !r.ok);
await client.end();
await dropDatabase(DBNAME);
mkdirSync(join(here, '..', '..', '..', 'docs', 'fase1'), { recursive: true });
writeFileSync(join(here, '..', '..', '..', 'docs', 'fase1', 'resultado_60_pruebas.json'),
  JSON.stringify({ postgres: pgVersion, migrations: applied, total: results.length, ok, results }, null, 2));
process.exit(failed.length === 0 ? 0 : 1);
