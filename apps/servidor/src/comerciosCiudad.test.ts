import { describe, expect, it } from 'vitest';
import { PERMISO_COMERCIOS, PERMISO_REGISTROS_CONTACTO } from '@tumbite/compartido';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { pasoDelComercio } from './comerciosCiudad';

/**
 * C-COMERCIOS-DEL-GERENTE (25 dic 2026, Richard: «piden aceptar la cuenta, nosotros la aceptamos, pero
 * luego se quedan allí») — todos los países. El Gerente ve los comercios de SU ciudad y en qué va cada
 * uno, con los aprobados sin carta arriba. Nace cerrado; sin el permiso el servidor rechaza la ruta; el
 * teléfono solo viaja con el permiso de contacto; y nunca ve los de otra ciudad.
 */
const VALENCIA = 'VE-CAR-VALENCIA';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
  )
    .bind(VALENCIA)
    .run();
  const a = await m.agente('Gerente De Ejemplo');
  return { m, a };
}

let n = 0;
async function comercio(
  m: Mundo,
  nombre: string,
  o: { zona?: string; estado?: string; platos?: number; dias?: number; prueba?: boolean } = {},
) {
  n++;
  const dueno = `dueno-${n}`;
  const id = `comercio-${n}`;
  await m.DB.prepare(
    `INSERT INTO usuarios (id, correo, nombre, telefono, rol, clave_hash, es_prueba)
     VALUES (?, ?, ?, ?, 'restaurante', 'x', ?)`,
  )
    .bind(
      dueno,
      `${dueno}@ejemplo.com`,
      `Dueña De Ejemplo ${n}`,
      `+58414111${1000 + n}`,
      o.prueba ? 1 : 0,
    )
    .run();
  const estado = o.estado ?? 'aprobado';
  await m.DB.prepare(
    `INSERT INTO restaurantes (id, dueno_id, nombre, telefono, estado, zona_id, aprobado_en)
     VALUES (?, ?, ?, ?, ?, ?, ${estado === 'aprobado' ? `datetime('now', '-${o.dias ?? 0} days')` : 'NULL'})`,
  )
    .bind(id, dueno, nombre, `0414-555${1000 + n}`, estado, o.zona ?? EL_VIGIA.id)
    .run();
  for (let i = 0; i < (o.platos ?? 0); i++)
    await m.DB.prepare(
      'INSERT INTO platos (id, restaurante_id, nombre_es, precio_centavos) VALUES (?, ?, ?, 200)',
    )
      .bind(`${id}-p${i}`, id, `Plato ${i + 1}`)
      .run();
  return id;
}

const encender = async (m: Mundo, id: string, permiso: string) => {
  const r = await m.admin('PUT', 'permisos-gerentes', {
    tipo: 'gerente',
    id,
    permiso,
    activo: true,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
};

type Fila = {
  nombre: string;
  paso: string;
  productos: number;
  dias: number | null;
  telefono?: string;
};

describe('C-COMERCIOS-DEL-GERENTE', () => {
  it('el paso de cada comercio sale de su estado y de cuántos productos cargó', () => {
    expect(pasoDelComercio('pendiente', 5)).toBe('revision');
    expect(pasoDelComercio('aprobado', 0)).toBe('sin_carta');
    expect(pasoDelComercio('aprobado', 2)).toBe('pocos');
    expect(pasoDelComercio('aprobado', 3)).toBe('listo');
    expect(pasoDelComercio('pausado', 9)).toBe('pausado');
  });

  it('nace cerrado: sin el permiso el servidor rechaza la ruta', async () => {
    const { m, a } = await escenario();
    await comercio(m, 'Perros De Ejemplo');
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.permisos[PERMISO_COMERCIOS]).toBe(false);
    expect((await m.como(a.cookie, 'GET', 'city-businesses')).estado).toBe(403);
  });

  it('con el permiso ve solo los de su ciudad, con los aprobados sin carta arriba y sin teléfono', async () => {
    const { m, a } = await escenario();
    await comercio(m, 'Listo De Ejemplo', { platos: 3, dias: 9 });
    await comercio(m, 'Nuevo De Ejemplo', { estado: 'pendiente' });
    await comercio(m, 'Sin Carta Reciente', { dias: 1 });
    await comercio(m, 'Sin Carta Vieja', { dias: 6 });
    await comercio(m, 'Un Solo Plato', { platos: 1, dias: 2 });
    await comercio(m, 'Rechazado De Ejemplo', { estado: 'rechazado' });
    await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    await comercio(m, 'Cuenta De Prueba', { prueba: true });
    await encender(m, a.id, PERMISO_COMERCIOS);

    const r = await m.como(a.cookie, 'GET', 'city-businesses');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const filas = r.datos.comercios as Fila[];
    expect(filas.map((f) => [f.nombre, f.paso])).toEqual([
      ['Sin Carta Vieja', 'sin_carta'],
      ['Sin Carta Reciente', 'sin_carta'],
      ['Un Solo Plato', 'pocos'],
      ['Nuevo De Ejemplo', 'revision'],
      ['Listo De Ejemplo', 'listo'],
    ]);
    expect(filas[0]?.dias).toBe(6);
    expect(r.datos.totales).toEqual({ sin_carta: 2, pocos: 1, revision: 1, listo: 1, pausado: 0 });
    expect(r.datos.paraEmpezar).toBe(3);
    expect(r.datos.conContacto).toBe(false);
    expect(filas.every((f) => !('telefono' in f))).toBe(true);
    expect(JSON.stringify(r.datos)).not.toContain('0414-555');
  });

  it('el gerente de operaciones, con su permiso, ve solo la ciudad base', async () => {
    const { m, a } = await escenario();
    await comercio(m, 'Perros De Ejemplo');
    await comercio(m, 'De Otra Ciudad', { zona: VALENCIA });
    const lista = await m.como(a.cookie, 'GET', 'operations');
    const ag = await m.como(a.cookie, 'POST', 'operations', {
      nombre: 'Operaciones De Ejemplo',
      telefono: '0414-9990022',
      zonaId: lista.datos.ciudades[0].id,
      parteBp: 1_000,
      pin: PIN_PRUEBA,
    });
    expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
    const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: '0414-9990022' });
    const v = await m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: r.datos.codigoPrueba },
      undefined,
      { cookie: m.galleta(r.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const op = m.galleta(v.res);
    expect((await m.como(op, 'GET', 'city-businesses')).estado).toBe(403);
    const dado = await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'operaciones',
      id: ag.datos.id,
      permiso: PERMISO_COMERCIOS,
      activo: true,
    });
    expect(dado.estado, JSON.stringify(dado.datos)).toBe(200);
    const vista = await m.como(op, 'GET', 'city-businesses');
    expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
    expect((vista.datos.comercios as Fila[]).map((c) => c.nombre)).toEqual(['Perros De Ejemplo']);
  });

  it('el teléfono del comercio viaja solo con el permiso de ver el contacto', async () => {
    const { m, a } = await escenario();
    await comercio(m, 'Perros De Ejemplo');
    await encender(m, a.id, PERMISO_COMERCIOS);
    await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: 'registros.ver',
      activo: true,
    });
    await encender(m, a.id, PERMISO_REGISTROS_CONTACTO);
    const r = await m.como(a.cookie, 'GET', 'city-businesses');
    expect(r.datos.conContacto).toBe(true);
    expect((r.datos.comercios as Fila[])[0]?.telefono).toMatch(/^0414-555/);
  });
});
