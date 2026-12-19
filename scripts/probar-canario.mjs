import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vigilar } from './canario-externo.mjs';
const fecha = Date.now();
const externo = 'https://equipo.invalid/privado';
const celda = { celda: 'VE-MER', responde: true, tablas: 100 };
const central = {
  servicio: 'Divoox',
  ok: true,
  piezas: { base: 'ok', esquema: 'ok' },
  celdas: null,
};
const regional = { ...central, piezas: { ...central.piezas, celdas: 'ok' }, celdas: [celda] };
const estado = {
  general: 'operativo',
  comprobado: new Date(fecha).toISOString(),
  componentes: [{ clave: 'base', nivel: 'operativo' }],
};
for (const [nombre, s, e, esperadas, fallo, destino = externo, codigo = 200] of [
  ['central', central, estado, '', null],
  ['regional', regional, estado, 'VE-MER', null],
  ['corte total', null, null, 'VE-MER', 'salud sin respuesta válida'],
  ['error 503', 503, estado, '', 'salud HTTP 503'],
  [
    '200 engañoso',
    { ...central, piezas: { base: 'error', esquema: 'ok' } },
    estado,
    '',
    'base central',
  ],
  ['celda omitida', regional, estado, 'VE-MER,VE-BOL', 'ausente VE-BOL'],
  ['inventario borrado', central, estado, 'VE-MER', 'ausente VE-MER'],
  [
    'base caída',
    { ...regional, celdas: [{ ...celda, responde: false }] },
    estado,
    '',
    'sin base VE-MER',
  ],
  [
    'medición antigua',
    central,
    { ...estado, comprobado: new Date(fecha - 1800001).toISOString() },
    '',
    'medición sin vigencia',
  ],
  [
    'medición futura',
    central,
    { ...estado, comprobado: new Date(fecha + 120000).toISOString() },
    '',
    'medición sin vigencia',
  ],
  ['público degradado', central, { ...estado, general: 'degradado' }, '', 'estado público'],
  ['receptor caído', central, estado, '', null, externo, 503],
  ['sin configurar', central, estado, '', null, ''],
  ['mismo dominio', central, estado, '', null, 'https://divoox.com/'],
  ['sin TLS', central, estado, '', null, 'http://equipo.invalid/'],
  [
    'inventario duplicado',
    { ...regional, celdas: [celda, celda] },
    estado,
    '',
    'inventario inválido',
  ],
  ['html', central, 'html', '', 'estado-publico sin respuesta válida'],
])
  test(nombre, async () => {
    const enviados = [];
    const transporte = async (url, op) => {
      assert.equal(op.redirect, 'error');
      if (op.method === 'POST') {
        enviados.push(JSON.parse(op.body));
        return new Response('', { status: codigo });
      }
      const dato = url.endsWith('/salud') ? s : e;
      if (!dato) throw Error('red interrumpida');
      if (dato === 'html') return new Response('<html>');
      return Response.json(
        { ...dato, persona: 'NO_EXPORTAR' },
        { status: dato === 503 ? 503 : 200 },
      );
    };
    const r = await vigilar(transporte, destino, esperadas, fecha);
    assert.equal(r.aceptado, destino === externo && codigo === 200);
    assert.equal(r.parte.estado, fallo ? 'alerta' : 'operativo');
    if (fallo) assert.ok(r.parte.fallos.includes(fallo));
    assert.deepEqual(enviados, destino === externo ? [r.parte] : []);
    assert.doesNotMatch(JSON.stringify(r), /NO_EXPORTAR|privado/);
  });
