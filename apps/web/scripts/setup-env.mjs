// Genera apps/web/.env.local a partir del .env.local de la raiz, copiando SOLO las variables que necesita el proceso web.
// El proceso web nunca recibe MAREVIX_PLATFORM_PASSWORD, MAREVIX_OWNER_PASSWORD ni PG_ADMIN_*. No imprime valores secretos.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const rootFile = join(here, '..', '..', '..', '.env.local');
const webFile = join(here, '..', '.env.local');

if (!existsSync(rootFile)) {
  console.error('Falta .env.local en la raiz de MAREVIX. Copie .env.example a .env.local y complete los valores (ver docs/SETUP_WINDOWS.md).');
  process.exit(1);
}
const root = parseEnv(readFileSync(rootFile, 'utf8'));
const prev = existsSync(webFile) ? parseEnv(readFileSync(webFile, 'utf8')) : {};
const need = (k) => { if (!root[k]) { console.error(`Falta ${k} en .env.local de la raiz.`); process.exit(1); } return root[k]; };

if (!['127.0.0.1', 'localhost', '::1'].includes(need('PGHOST'))) { console.error('PGHOST debe ser local (127.0.0.1 o localhost).'); process.exit(1); }

const out = {
  PGHOST: need('PGHOST'),
  PGPORT: need('PGPORT'),
  MAREVIX_DB_NAME: root.MAREVIX_DB_NAME || 'marevix_dev',
  MAREVIX_APP_PASSWORD: need('MAREVIX_APP_PASSWORD'),
  MAREVIX_AUTH_PASSWORD: need('MAREVIX_AUTH_PASSWORD'),
  BETTER_AUTH_URL: prev.BETTER_AUTH_URL || 'http://localhost:3000',
  BETTER_AUTH_SECRET: prev.BETTER_AUTH_SECRET || randomBytes(32).toString('base64url'),
};
writeFileSync(webFile, Object.entries(out).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
console.log(`apps/web/.env.local ${existsSync(webFile) && prev.BETTER_AUTH_SECRET ? 'actualizado (se conserva el secreto de sesion)' : 'creado'} con ${Object.keys(out).length} variables (sin credenciales de plataforma, propietario ni administrador).`);
