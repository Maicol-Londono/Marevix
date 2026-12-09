import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Carga .env.local de la raiz del monorepo (solo valores locales; el archivo esta ignorado por Git). */
export function loadLocalEnv(): void {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const file = join(root, '.env.local');
  if (existsSync(file)) process.loadEnvFile(file);
}

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name} (ver .env.example)`);
  return v;
}

export type MarevixRole = 'owner' | 'app' | 'platform' | 'auth';
export const ROLE_NAMES: Record<MarevixRole, string> = {
  owner: 'marevix_owner',
  app: 'marevix_app',
  platform: 'marevix_platform',
  auth: 'marevix_auth',
};

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/** Barrera de aislamiento: Fase 1 solo admite bases en localhost. */
export function assertLocalHost(host: string): void {
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Host ${host} rechazado: la Fase 1 solo se conecta a una base local (127.0.0.1/localhost).`);
  }
}

export function connectionConfig(role: MarevixRole | 'admin', database: string) {
  const host = need('PGHOST');
  assertLocalHost(host);
  const port = Number(need('PGPORT'));
  if (role === 'admin') {
    return { host, port, database, user: need('PG_ADMIN_USER'), password: need('PG_ADMIN_PASSWORD') };
  }
  return { host, port, database, user: ROLE_NAMES[role], password: need(`MAREVIX_${role.toUpperCase()}_PASSWORD`) };
}
