import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCampaignInput } from '../../../apps/web/src/server/brief.ts';

const ok = { name: 'Campaña de agua', objective: 'Informar sobre el servicio', servicio: 'Tratamiento de aguas', publicoObjetivo: 'Gerentes de planta', canales: ['instagram', 'linkedin'], idioma: 'es', cantidadPublicaciones: '4', indicaciones: '', startsOn: '2027-01-04', endsOn: '2027-01-31' };

test('brief valido se normaliza', () => {
  const r = parseCampaignInput(ok);
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.value.brief.cantidadPublicaciones, 4); assert.deepEqual(r.value.brief.canales, ['instagram', 'linkedin']); }
});
test('rechaza canal desconocido, cantidad fuera de rango, fechas invertidas o inexistentes y textos vacios', () => {
  for (const bad of [{ canales: ['tiktok'] }, { canales: [] }, { cantidadPublicaciones: '13' }, { cantidadPublicaciones: '0' }, { cantidadPublicaciones: '2.5' },
    { startsOn: '2027-02-30' }, { endsOn: '2026-01-01' }, { name: ' ' }, { idioma: 'fr' }, { indicaciones: 'x'.repeat(1001) }]) {
    assert.equal(parseCampaignInput({ ...ok, ...bad }).ok, false, JSON.stringify(bad));
  }
});
test('ignora campos extra: el cliente no puede inyectar empresa, estado ni creador', () => {
  const r = parseCampaignInput({ ...ok, clientId: 'x', status: 'ACTIVE', createdBy: 'y' });
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(Object.keys(r.value).sort(), ['brief', 'endsOn', 'name', 'objective', 'startsOn']);
});
