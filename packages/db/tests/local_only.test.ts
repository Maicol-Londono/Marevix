// Los scripts y la configuracion de Prisma rechazan cualquier host que no sea local. No necesita base de datos.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLocalHost, connectionConfig } from '../src/env.ts';

const here = dirname(fileURLToPath(import.meta.url));

describe('Solo conexiones locales', () => {
  test('assertLocalHost acepta 127.0.0.1, localhost y ::1 y rechaza el resto', () => {
    for (const h of ['127.0.0.1', 'localhost', '::1']) assert.doesNotThrow(() => assertLocalHost(h), h);
    for (const h of ['10.0.0.5', '192.168.1.20', 'db.example.com', '127.0.0.2', '0.0.0.0', '']) {
      assert.throws(() => assertLocalHost(h), /rechazado/, h);
    }
  });

  test('connectionConfig rechaza PGHOST no local para todos los roles', () => {
    const saved = { h: process.env.PGHOST, p: process.env.PGPORT };
    process.env.PGHOST = '203.0.113.10'; process.env.PGPORT = '5432';
    try {
      for (const r of ['admin', 'owner', 'app', 'platform', 'auth'] as const) assert.throws(() => connectionConfig(r, 'x'), /rechazado/, r);
    } finally {
      if (saved.h === undefined) delete process.env.PGHOST; else process.env.PGHOST = saved.h;
      if (saved.p === undefined) delete process.env.PGPORT; else process.env.PGPORT = saved.p;
    }
  });

  test('prisma.config.ts rechaza PGHOST no local al cargarse', async () => {
    const saved = process.env.PGHOST;
    process.env.PGHOST = 'prod-db.example.com';
    try {
      await assert.rejects(() => import(`../prisma.config.ts?x=${Date.now()}`), /rechazado/);
    } finally { if (saved === undefined) delete process.env.PGHOST; else process.env.PGHOST = saved; }
  });

  test('ningun script ni modulo crea conexiones pg sin pasar por connectionConfig', () => {
    for (const dir of ['../scripts', '../src']) {
      for (const f of readdirSync(join(here, dir)).filter((n) => n.endsWith('.ts'))) {
        const text = readFileSync(join(here, dir, f), 'utf8');
        for (const m of text.matchAll(/new (?:pg\.)?(?:Client|Pool)\(([^)]*)\)/g)) {
          assert.match(m[1] ?? '', /connectionConfig|cfg/, `${dir}/${f}: conexion pg sin connectionConfig`);
        }
        assert.ok(!/(host|connectionString)\s*:\s*['"`]/.test(text), `${dir}/${f}: host/URL escritos a mano`);
      }
    }
  });
});
