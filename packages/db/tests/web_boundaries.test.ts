// Fronteras de seguridad del proceso web (comprobaciones estaticas, sin dependencias nuevas).
//  - El codigo de apps/web nunca nombra credenciales ni roles privilegiados.
//  - Registro publico deshabilitado en la configuracion de Better Auth.
//  - apps/web/scripts/setup-env.mjs solo copia las variables permitidas al .env.local de la web.
//  - Ninguna ruta lee la empresa activa del navegador (cookies, cabeceras, parametros): se resuelve en el servidor.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const web = join(root, 'apps', 'web');

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === '.git') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc); else if (/\.(ts|tsx|mjs|css)$/.test(name)) acc.push(p);
  }
  return acc;
}
const strip = (t: string) => t.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

describe('El proceso web no toca credenciales ni roles privilegiados', () => {
  const FORBIDDEN = [/MAREVIX_PLATFORM_PASSWORD/, /MAREVIX_OWNER_PASSWORD/, /PG_ADMIN_/, /marevix_platform/, /marevix_owner/, /@marevix\/db\/platform/, /withPlatform/, /createPlatformDb/, /BYPASSRLS/i];
  test('apps/web/src no menciona ninguno', () => {
    const bad: string[] = [];
    for (const f of walk(join(web, 'src'))) {
      const text = strip(readFileSync(f, 'utf8'));
      for (const re of FORBIDDEN) if (re.test(text)) bad.push(`${relative(root, f)}: ${re}`);
    }
    assert.deepEqual(bad, []);
  });
  test('la web solo usa roles marevix_app (createAppDb) y marevix_auth (Better Auth)', () => {
    const db = readFileSync(join(web, 'src/server/db.ts'), 'utf8');
    assert.match(db, /createAppDb/);
    const auth = readFileSync(join(web, 'src/server/auth.ts'), 'utf8');
    assert.match(auth, /user: 'marevix_auth'/);
    assert.ok(!/user: 'marevix_(app|platform|owner)'/.test(auth));
  });
});

describe('Autenticacion minima', () => {
  const auth = readFileSync(join(web, 'src/server/auth.ts'), 'utf8');
  test('registro publico deshabilitado, sin proveedores sociales ni verificacion de correo', () => {
    assert.match(auth, /disableSignUp: true/);
    assert.ok(!/socialProviders|sendResetPassword|sendVerificationEmail|organization\(|admin\(/.test(auth));
  });
  test('no existe pagina ni accion de registro', () => {
    const files = walk(join(web, 'src')).map((f) => relative(web, f).replaceAll('\\', '/'));
    assert.ok(!files.some((f) => /sign-?up|registro|register/i.test(f)), files.join(','));
    const actions = readFileSync(join(web, 'src/app/login/actions.ts'), 'utf8');
    assert.ok(!/signUp/i.test(actions));
  });
  test('la empresa activa no se toma de cookies, cabeceras ni parametros', () => {
    const s = readFileSync(join(web, 'src/server/session.ts'), 'utf8');
    assert.ok(!/cookies\(|searchParams|params\b/.test(strip(s)), 'session.ts no lee datos del navegador salvo la sesion');
    assert.match(s, /withUser\(\{ userId: session\.user\.id \}/);
  });
});

describe('Entorno de la web', () => {
  test('setup-env.mjs copia solo las variables permitidas', () => {
    const t = readFileSync(join(web, 'scripts/setup-env.mjs'), 'utf8');
    const keys = [...t.matchAll(/^\s{2}([A-Z_]+):/gm)].map((m) => m[1]).sort();
    assert.deepEqual(keys, ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'MAREVIX_APP_PASSWORD', 'MAREVIX_AUTH_PASSWORD', 'MAREVIX_DB_NAME', 'PGHOST', 'PGPORT']);
  });
  test('los datos de demostracion no tocan la base de datos', () => {
    const d = strip(readFileSync(join(web, 'src/demo/data.ts'), 'utf8'));
    assert.ok(!/@marevix\/db|prisma|pg'|INSERT|SELECT/i.test(d));
  });
});
