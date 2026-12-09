import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'prisma/config';

// Carga .env.local de la raiz (solo valores locales).
const envFile = join(import.meta.dirname, '..', '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const host = process.env.PGHOST ?? '127.0.0.1';
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`Host ${host} rechazado: solo base local.`);

// Prisma solo introspecciona/genera con el rol dueño; las migraciones las aplica scripts/migrate.ts (SQL propio).
const url = `postgresql://marevix_owner:${process.env.MAREVIX_OWNER_PASSWORD ?? ''}@${host}:${process.env.PGPORT ?? '54329'}/${process.env.MAREVIX_DB_NAME ?? 'marevix_dev'}`;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url },
});
