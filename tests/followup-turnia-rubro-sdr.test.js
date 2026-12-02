'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const U = require('../prospecting/units.js');
const F = require('../prospecting/followup.js');
const C = require('../prospecting/core.js');
const app = fs.readFileSync(path.join(__dirname, '../prospecting/app.js'), 'utf8');

test('Turnia: el rubro sale de su columna o, si no hay, de la lista, la fuente o el nombre; lo dental gana', () => {
  const t = U.get('turnia');
  assert.deepEqual(t.rubros.map(([k]) => k), ['odontologos', 'esteticas']);
  assert.equal(t.rubroOf({ name: 'Consultorio Dr. Pérez' }), 'odontologos');
  assert.equal(t.rubroOf({ segment: 'Centro estético' }), 'esteticas');
  assert.equal(t.rubroOf({ campaign: 'Lista 7 · Clínicas estéticas' }), 'esteticas');
  assert.equal(t.rubroOf({ name: 'Spa & Belleza Mar' }), 'esteticas');
  assert.equal(t.rubroOf({ name: 'Estética Dental Sur' }), 'odontologos');
  assert.equal(t.rubroOf({ segment: 'Odontología', name: 'Centro Estético' }), 'odontologos');
  assert.equal(t.rubroOf({}), 'odontologos');
});

test('Turnia: el SDR es Axel, Facundo (o Facu) o «sin»', () => {
  const t = U.get('turnia');
  assert.deepEqual(['Axel', 'axel laban', 'Facundo', 'Facu', '', 'Juan'].map((v) => t.sdrOf({ sdr: v })), ['axel', 'axel', 'facundo', 'facundo', 'sin', 'sin']);
});

test('La planilla de Turnia reconoce Rubro, Tipo y «Creado por»; el rubro queda en la cuenta y en «Por segmento»', () => {
  const t = U.get('turnia');
  const cols = C.mapHeaders(['Código', 'Nombre', 'Tipo de teléfono', 'Tipo', 'Creado por']);
  assert.equal(cols.segment, 3);
  assert.equal(cols.phoneKind, 2);
  assert.equal(cols.sdr, 4);
  assert.equal(C.mapHeaders(['Nombre', 'Rubro']).segment, 1);
  assert.ok(t.dims.some(([k]) => k === 'rubro'));
  const a = t.enrich({ name: 'Centro Estético Lumière', stage: 'por_contactar' });
  assert.equal(a.rubro, 'Clínicas estéticas');
});

test('La cola guarda el rubro y el SDR si Turnia los manda', () => {
  const n = F.normalize({ turnia: { queue: [{ id: 'c1', name: 'Lumière', stage: 'no-contactado', action: 'Saludo', rubro: 'Centro estético', sdr: 'Axel' }] } });
  assert.equal(n.queue[0].segment, 'Centro estético');
  assert.equal(n.queue[0].sdr, 'Axel');
});

test('Rubro y SDR: arriba de la cola y en Prospectos, y filtran la lista y las tarjetas', () => {
  assert.match(app, /scope==='turnia'\?fuTagBars\(q,untagged,'queue'\):''/);
  assert.match(app, /fuTagBars\(q, loose, 'prospectos'\)/);
  assert.match(app, /if\(!fuTagOk\(x,q,skip\)\)return false;/);
  assert.match(app, /fuExecutor\(x\)===q\.executor\)&&fuTagOk\(x,q\)&&inTime\(x\)/);
  assert.match(app, /case 'tag-rubro': case 'tag-sdr':/);
});

test('Prospectos de Turnia lista toda su base (no solo lo que ya tiene tarea) y marca si está en la cola', () => {
  assert.match(app, /if \(fuScope\(\) === 'turnia' && !state\.demo\) return fuTurniaProspectos\(\);/);
  const fn = app.slice(app.indexOf('  function fuTurniaProspectos'), app.indexOf("  // Native Habita interaction"));
  assert.match(fn, /accounts\.map\(a=>/);
  assert.match(fn, /Todavía no entró/);
  assert.match(fn, /data-fu="tp-status"/);
  assert.match(app, /case 'tp-status':/);
});
