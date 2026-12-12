import { describe, expect, it } from 'vitest';
import { avisosParaCentral, sincronizarAvisosZona } from './avisosZona';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «deberían ya descentralizarse en cada punto. No
 * centralizarlo conmigo») — todos los países. El aviso de una zona le sale a quien puede resolverlo ahí:
 * tarea al Gerente de Operaciones, reporte al Gerente de Zona. Al superadmin solo le sube si la zona no
 * tiene gerente local o nadie lo atendió en 24 horas, y resumido.
 */

const OTRA = 'VE-EJ-OTRA';
const OP_TEL = '0414-9990011';

/** Un conductor real (correo de verdad, vehículo aprobado) en la zona: con él, la zona cuenta. */
async function conductorReal(m: Mundo, zona: string) {
  const c = await conductorDeMoto(m.e.m, { lat: EL_VIGIA.lat, lng: EL_VIGIA.lng }, zona);
  await m.DB.prepare('UPDATE usuarios SET correo = ?, es_prueba = 0 WHERE id = ?')
    .bind(`real.${c.id.slice(0, 8)}@gmail.com`, c.id)
    .run();
}

async function entrarOperador(m: Mundo) {
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba, pin: PIN_PRUEBA },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  return m.galleta(v.res);
}

async function escenario({ conOperaciones = true } = {}) {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  await m.DB.prepare(
    "UPDATE zonas SET responsable_nombre = '', responsable_telefono = '', responsable_heredado_de = '' WHERE id = ?",
  )
    .bind(EL_VIGIA.id)
    .run();
  const a = await m.agente('José Martínez');
  await conductorReal(m, EL_VIGIA.id);
  let op = '';
  if (conOperaciones) {
    const lista = await m.como(a.cookie, 'GET', 'operations');
    const alta = await m.como(a.cookie, 'POST', 'operations', {
      nombre: 'Ana Ejemplo',
      telefono: OP_TEL,
      zonaId: lista.datos.ciudades[0].id,
      parteBp: 1_000,
      pin: PIN_PRUEBA,
    });
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
    op = await entrarOperador(m);
  }
  return { m, a, op };
}

const telefonoZona = async (m: Mundo, id: string) =>
  m.DB.prepare(
    'SELECT responsable_telefono AS t, responsable_por AS por, responsable_aceptado_en AS en FROM zonas WHERE id = ?',
  )
    .bind(id)
    .first<{ t: string; por: string; en: string | null }>();

describe('C-AVISOS-ZONA-LOCALES: el aviso de una zona va a su gente, no al superadmin', () => {
  it('pánico sin responsable: tarea al Gerente de Operaciones, reporte al Gerente de Zona, nada al superadmin', async () => {
    const { m, a, op } = await escenario();
    const deOp = await m.como(op, 'GET', 'zone-tasks');
    expect(deOp.estado, JSON.stringify(deOp.datos)).toBe(200);
    expect(deOp.datos.tareas.map((t: { tipo: string }) => t.tipo)).toEqual([
      'panico_sin_responsable',
    ]);
    expect(deOp.datos.reporte).toBeNull();
    const deGerente = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(deGerente.datos.tareas).toEqual([]);
    expect(deGerente.datos.reporte).toEqual([
      { tipo: 'panico_sin_responsable', horas: 0, aCargo: ['Ana E.'] },
    ]);
    const central = await m.admin('GET', 'avisos-zona');
    expect(central.estado, JSON.stringify(central.datos)).toBe(200);
    expect(central.datos.escalados).toEqual([]);
    expect(central.datos.enManosLocales).toBe(1);
  });

  it('el Gerente de Operaciones se pone como contacto con su casilla y su propio número; puede quitarse', async () => {
    const { m, op } = await escenario();
    const sin = await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: false });
    expect(sin.estado).toBe(400);
    expect((await telefonoZona(m, EL_VIGIA.id))?.t ?? '').toBe('');
    const si = await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true });
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
    expect(si.datos.tareas).toEqual([]);
    expect(si.datos.contactoPanico).toEqual({ nombre: 'Ana E.', esMio: true });
    const z = await telefonoZona(m, EL_VIGIA.id);
    expect(z?.t).toBe('+584149990011');
    expect(z?.por).toMatch(/^op:/);
    expect(z?.en).toBeTruthy();
    const fuera = await m.como(op, 'DELETE', 'zone-tasks/panic-contact');
    expect(fuera.estado).toBe(200);
    expect((await telefonoZona(m, EL_VIGIA.id))?.t).toBe('');
  });

  it('nadie quita ni reemplaza el número que puso otro desde su panel; el Gerente no ve el número', async () => {
    const { m, a, op } = await escenario();
    expect((await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true })).estado).toBe(
      200,
    );
    expect((await m.como(a.cookie, 'DELETE', 'zone-tasks/panic-contact')).estado).toBe(403);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.contactoPanico).toEqual({ nombre: 'Ana E.', esMio: false });
    expect(JSON.stringify(g.datos)).not.toContain('9990011');
  });

  it('sin Gerentes de Operaciones, la tarea es del Gerente de Zona', async () => {
    const { m, a } = await escenario({ conOperaciones: false });
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas.map((t: { tipo: string }) => t.tipo)).toEqual(['panico_sin_responsable']);
    expect(g.datos.reporte[0].aCargo).toEqual(['José M.']);
  });

  it('a las 24 horas sin atender sube al superadmin, una sola tarjeta resumida', async () => {
    const { m } = await escenario();
    expect(await sincronizarAvisosZona(m.DB)).toEqual({ nuevos: 1, resueltos: 0 });
    expect(await sincronizarAvisosZona(m.DB)).toEqual({ nuevos: 0, resueltos: 0 });
    await m.DB.prepare("UPDATE avisos_zona SET desde = datetime('now', '-25 hours')").run();
    const c = await avisosParaCentral(m.DB);
    expect(c.escalados).toMatchObject([
      { zonaId: EL_VIGIA.id, tipo: 'panico_sin_responsable', motivo: 'sin_atender' },
    ]);
    expect(c.escalados[0]!.horas).toBeGreaterThanOrEqual(24);
  });

  it('una zona sin ningún gerente local sube directo, y al resolverse el aviso se borra', async () => {
    const { m } = await escenario({ conOperaciones: false });
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    )
      .bind(OTRA)
      .run();
    await conductorReal(m, OTRA);
    const c = await avisosParaCentral(m.DB);
    const deOtra = c.escalados.filter((e) => e.zonaId === OTRA).map((e) => [e.tipo, e.motivo]);
    expect(deOtra).toEqual([
      ['zona_sin_gerente', 'solo_central'],
      ['panico_sin_responsable', 'sin_gerente_local'],
    ]);
    await sincronizarAvisosZona(m.DB);
    await m.DB.prepare("UPDATE zonas SET responsable_telefono = '+584121112233' WHERE id = ?")
      .bind(OTRA)
      .run();
    expect((await sincronizarAvisosZona(m.DB)).resueltos).toBe(1);
  });

  it('cada gerente solo ve y toca su zona', async () => {
    const { m, op } = await escenario();
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    )
      .bind(OTRA)
      .run();
    await conductorReal(m, OTRA);
    const t = await m.como(op, 'GET', 'zone-tasks');
    expect(t.datos.zona.id).toBe(EL_VIGIA.id);
    expect(JSON.stringify(t.datos)).not.toContain(OTRA);
    await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true });
    expect((await telefonoZona(m, OTRA))?.t ?? '').toBe('');
  });

  it('un gerente de operaciones o de zona no puede abrir las rutas del superadmin', async () => {
    const { m, op } = await escenario();
    const r = await m.e.m.llamar('GET', '/datos/admin/avisos-zona', undefined, undefined, {
      cookie: op,
    });
    expect([401, 403]).toContain(r.estado);
  });
});
