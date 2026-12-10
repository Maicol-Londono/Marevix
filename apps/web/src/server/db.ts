// Acceso a datos del proceso web: SOLO el rol marevix_app (RLS) mediante createAppDb. Nunca marevix_platform.
import { createAppDb, type AppDb } from '@marevix/db';

const g = globalThis as unknown as { __marevixDb?: AppDb; __marevixSafe?: Promise<unknown> };

export function db(): AppDb {
  g.__marevixDb ??= createAppDb({ database: process.env.MAREVIX_DB_NAME ?? 'marevix_dev', max: 5 });
  return g.__marevixDb;
}

/** Verificacion de arranque (riesgo P4): se niega a servir datos si el rol de BD tiene privilegios de mas. */
export async function dbReady(): Promise<AppDb> {
  const d = db();
  g.__marevixSafe ??= d.assertSafe();
  await g.__marevixSafe;
  return d;
}
