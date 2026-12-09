// Aplica las migraciones SQL de packages/db/migrations con el rol marevix_owner, solo en base local.
// Cada migracion corre en una transaccion; se registra su hash para detectar ediciones posteriores.
import pg from 'pg';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectionConfig, loadLocalEnv, need } from '../src/env.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

export async function migrate(database: string): Promise<string[]> {
  const c = new pg.Client(connectionConfig('owner', database));
  await c.connect();
  const applied: string[] = [];
  try {
    // Tabla de control en un esquema propio (fuera de public/auth, que audita el esquema de pruebas).
    await c.query('CREATE SCHEMA IF NOT EXISTS meta');
    await c.query(`CREATE TABLE IF NOT EXISTS meta.schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Map((await c.query('SELECT name, checksum FROM meta.schema_migrations')).rows.map((r) => [r.name as string, r.checksum as string]));
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      const sql = readFileSync(join(dir, file), 'utf8');
      const sum = createHash('sha256').update(sql).digest('hex');
      const prev = done.get(file);
      if (prev) {
        if (prev !== sum) throw new Error(`La migracion ${file} ya aplicada fue modificada (checksum distinto). No se edita una migracion aplicada.`);
        continue;
      }
      await c.query('BEGIN');
      try {
        await c.query(sql);
        await c.query('INSERT INTO meta.schema_migrations(name, checksum) VALUES ($1, $2)', [file, sum]);
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK');
        throw new Error(`Fallo la migracion ${file}: ${(e as Error).message}`);
      }
      applied.push(file);
    }
  } finally {
    await c.end();
  }
  return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadLocalEnv();
  const db = need('MAREVIX_DB_NAME');
  const applied = await migrate(db);
  console.log(applied.length ? `aplicadas: ${applied.join(', ')}` : 'sin migraciones pendientes');
}
