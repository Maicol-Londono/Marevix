// Regla de trabajo: todo lo visible tiene ayuda "?" y aparece en la Guia de usuario (ver docs/REGLAS_DE_TRABAJO.md).
// Comprobacion estatica: verifica que la ayuda exista y este conectada, no que el texto sea correcto.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUIDE_VIEWS, HELP } from '../../../apps/web/src/help/catalog.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const src = join(root, 'apps', 'web', 'src');
const appDir = join(src, 'app', '(app)');
const rel = (f: string) => relative(root, f).replaceAll('\\', '/');

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc); else if (/\.tsx?$/.test(name)) acc.push(p);
  }
  return acc;
}
const read = (f: string) => readFileSync(f, 'utf8');
const keys = Object.keys(HELP);
// Entradas que no son una vista ni una tarjeta de GUIDE_VIEWS: se explican en la Guia de otra forma.
const OUTSIDE_VIEWS = new Set(['empresa-activa', 'guia']);
const NO_HELP_PAGES = new Set(['sin-empresa']);

const pages = walk(appDir).filter((f) => f.endsWith('page.tsx') && !NO_HELP_PAGES.has(f.split(/[\\/]/).slice(-2)[0]!));
const usedIds = (): Set<string> => {
  const used = new Set<string>();
  for (const f of walk(src)) {
    if (f.endsWith('catalog.ts')) continue;
    for (const m of read(f).matchAll(/\b(?:help|id)=(?:"([^"]+)"|\{'([^']+)'\})/g)) used.add((m[1] ?? m[2])!);
  }
  return used;
};

describe('Ayuda y Guia de usuario', () => {
  test('cada vista (page.tsx) declara la ayuda de su pagina', () => {
    const bad = pages.filter((f) => !/<PageHeader[^>]*\bhelp=/.test(read(f))).map(rel);
    assert.deepEqual(bad, [], `Vistas sin help en PageHeader: ${bad.join(', ')}`);
  });

  test('las vistas no usan <h2> suelto: las tarjetas usan CardHead con ayuda (la Guia es la excepcion)', () => {
    const bad = pages.filter((f) => !/[\\/]guia[\\/]/.test(f) && /<h2[\s>]/.test(read(f))).map(rel);
    assert.deepEqual(bad, [], `Vistas con <h2> sin ayuda: ${bad.join(', ')}`);
  });

  test('cada StatCard tiene help', () => {
    const bad: string[] = [];
    for (const f of walk(src)) for (const m of read(f).matchAll(/<StatCard\b[^>]*>/g)) if (!/\bhelp=/.test(m[0])) bad.push(rel(f));
    assert.deepEqual(bad, [], `StatCard sin help: ${bad.join(', ')}`);
  });

  test('toda clave de ayuda usada existe en el catalogo', () => {
    const missing = [...usedIds()].filter((id) => !keys.includes(id) && /^[a-z][a-z0-9.-]*$/.test(id) && (id.includes('.') || ['dashboard', 'campanas', 'contenido', 'aprobaciones', 'configuracion', 'guia', 'empresa-activa'].includes(id)));
    assert.deepEqual(missing, [], `Claves usadas que no existen en HELP: ${missing.join(', ')}`);
  });

  test('ninguna entrada del catalogo queda sin usar', () => {
    const used = usedIds();
    const orphan = keys.filter((k) => !used.has(k));
    assert.deepEqual(orphan, [], `Entradas de HELP que ninguna pantalla muestra: ${orphan.join(', ')}`);
  });

  test('toda entrada del catalogo aparece en la Guia (GUIDE_VIEWS) salvo las explicadas aparte', () => {
    const inGuide = new Set(GUIDE_VIEWS.flatMap((v) => [v.page, ...v.cards]));
    const missing = keys.filter((k) => !OUTSIDE_VIEWS.has(k) && !inGuide.has(k as never));
    assert.deepEqual(missing, [], `Entradas que la Guia no muestra: ${missing.join(', ')}`);
    const ghost = [...inGuide].filter((k) => !keys.includes(k));
    assert.deepEqual(ghost, [], `GUIDE_VIEWS referencia claves inexistentes: ${ghost.join(', ')}`);
  });

  test('cada ítem del menu tiene su seccion en la Guia', () => {
    const nav = read(join(src, 'components', 'nav.tsx'));
    const hrefs = [...nav.matchAll(/href: '([^']+)'/g)].map((m) => m[1]!).filter((h) => h !== '/guia');
    const guided = GUIDE_VIEWS.map((v) => v.href);
    const missing = hrefs.filter((h) => !guided.includes(h));
    assert.deepEqual(missing, [], `Ítems del menu sin seccion en la Guia: ${missing.join(', ')}`);
    assert.ok(hrefs.length > 0 && nav.includes("href: '/guia'"), 'El menu debe incluir la Guia de usuario');
  });

  test('todo texto de ayuda tiene titulo y explicacion', () => {
    for (const [k, v] of Object.entries(HELP)) {
      assert.ok(v.title.trim().length > 2 && v.what.trim().length > 10, `Entrada incompleta: ${k}`);
    }
  });
});
