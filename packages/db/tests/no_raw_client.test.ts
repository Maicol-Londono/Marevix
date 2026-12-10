// Restriccion estatica (sin dependencias nuevas): el cliente Prisma crudo y la entrada privilegiada no pueden usarse
// fuera de los lugares permitidos. Falla en `npm test` si alguien los importa donde no debe.
//  - Cliente crudo (generated/client, @prisma/*, createPrisma, PrismaClient): solo dentro de packages/db (src, scripts, tests, prisma.config.ts).
//  - @marevix/db/platform: solo desde packages/core/src/privileged/ (la futura capa de servicio privilegiada) y pruebas de packages/db.
//  - @marevix/db solo se importa por sus entradas publicas (exports del package.json), nunca por rutas internas.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const RAW = /(generated\/client|@prisma\/client|@prisma\/adapter-pg|\bcreatePrisma\b|\bPrismaClient\b|@marevix\/db\/src|packages\/db\/src|\bdb\/src\/)/;
const PLATFORM = /@marevix\/db\/platform/;
const norm = (p: string) => p.split(sep).join('/');

export function violations(file: string, text: string): string[] {
  const f = norm(file);
  const out: string[] = [];
  const insideDb = f.startsWith('packages/db/');
  const platformOk = f.startsWith('packages/core/src/privileged/') || insideDb;
  for (const [i, line] of text.split('\n').entries()) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;                 // comentarios
    if (!insideDb && RAW.test(line)) out.push(`${f}:${i + 1}: uso del cliente crudo fuera de packages/db`);
    if (!platformOk && PLATFORM.test(line)) out.push(`${f}:${i + 1}: @marevix/db/platform fuera de packages/core/src/privileged`);
  }
  return out;
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'generated' || name === '.next' || name === 'dist') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc); else if (/\.(ts|tsx|mts|mjs|js|jsx)$/.test(name)) acc.push(p);
  }
  return acc;
}

describe('El cliente Prisma crudo y la entrada de plataforma estan acotados', () => {
  test('el detector funciona (casos sinteticos)', () => {
    assert.equal(violations('apps/web/src/a.ts', `import { PrismaClient } from '@prisma/client';`).length, 1);
    assert.equal(violations('apps/web/src/a.ts', `import { createPrisma } from '@marevix/db';`).length, 1);
    assert.equal(violations('packages/core/src/x.ts', `import x from '../../db/src/generated/client.ts';`).length, 1);
    assert.equal(violations('apps/web/src/a.ts', `import { withTenant } from '../../../packages/db/src/tenant.ts';`).length, 1);
    assert.equal(violations('packages/core/src/x.ts', `import { createPrisma } from '../../db/src/client.ts';`).length, 1);
    assert.equal(violations('apps/web/src/a.ts', `import { withPlatform } from '@marevix/db/platform';`).length, 1);
    assert.equal(violations('packages/core/src/privileged/p.ts', `import { createPlatformDb } from '@marevix/db/platform';`).length, 0);
    assert.equal(violations('apps/web/src/a.ts', `import { createAppDb } from '@marevix/db';`).length, 0);
    assert.equal(violations('apps/web/src/a.ts', `// createPrisma no se usa aqui`).length, 0);
  });

  test('ningun archivo de apps/ ni packages/ viola la regla', () => {
    const files = [...walk(join(root, 'apps')), ...walk(join(root, 'packages'))];
    assert.ok(files.length > 5, 'se escanearon archivos');
    const all = files.flatMap((f) => violations(relative(root, f), readFileSync(f, 'utf8')));
    assert.deepEqual(all, []);
  });

  test('@marevix/db solo expone dos entradas y su indice ordinario no exporta el cliente crudo', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'packages/db/package.json'), 'utf8'));
    assert.deepEqual(Object.keys(pkg.exports).sort(), ['.', './platform']);
    const index = readFileSync(join(root, 'packages/db/src/index.ts'), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/createPrisma|PrismaClient|withPlatform|createPlatformDb|generated/.test(index), 'index.ts ordinario limpio');
  });
});
