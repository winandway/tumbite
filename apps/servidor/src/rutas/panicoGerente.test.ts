import { describe, expect, it } from 'vitest';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import { type Mundo, mundo } from '../pruebas/agentesMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «si yo no sé, menos van a saber los gerentes
 * de zona»): la pestaña «Pánico» del Gerente. Nace apagada; con `panico.zona` ve SOLO los pánicos de
 * los viajes de su ciudad, les escribe por el canal oficial y los cierra a su nombre.
 */
const VALENCIA = 'VE-CAR-VALENCIA';
let n = 0;

/** Un viaje con un pánico abierto en esa ciudad (lo demás del viaje lo prueban sus pruebas). */
async function panicoEn(m: Mundo, zona: string, respuesta: string | null = null) {
  n++;
  const cliente = `cliente-panico-${n}`;
  await m.DB.prepare(
    "INSERT INTO usuarios (id, correo, nombre, telefono, rol, clave_hash) VALUES (?, ?, ?, '+584140001234', 'cliente', 'x')",
  )
    .bind(cliente, `${cliente}@ejemplo.com`, `Pasajero De Ejemplo ${n}`)
    .run();
  await m.DB.prepare(
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 'buscando')",
  )
    .bind(`op-panico-${n}`, cliente, zona)
    .run();
  await m.DB.prepare(
    "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol, lat, lng, respuesta) VALUES (?, ?, ?, 'pasajero', 8.6, -71.6, ?)",
  )
    .bind(`panico-${n}`, `op-panico-${n}`, cliente, respuesta)
    .run();
  return `panico-${n}`;
}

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

describe('C-PANICO-PREGUNTA: la pestaña «Pánico» del Gerente de Zona', () => {
  it('nace apagada: sin el permiso, 403 y su panel lo sabe', async () => {
    const { m, a } = await escenario();
    await panicoEn(m, EL_VIGIA.id);
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.permisos[PERMISO_PANICO_ZONA]).toBe(false);
    const r = await m.como(a.cookie, 'GET', 'panic');
    expect(r.estado).toBe(403);
    expect(r.datos.codigo).toBe('sin_permiso_gerente');
  });

  it('con el permiso ve solo los de su ciudad, escribe por el canal oficial y cierra a su nombre', async () => {
    const { m, a } = await escenario();
    const suyo = await panicoEn(m, EL_VIGIA.id, 'bien');
    const ajeno = await panicoEn(m, VALENCIA);
    const r0 = await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_PANICO_ZONA,
      activo: true,
    });
    expect(r0.estado, JSON.stringify(r0.datos)).toBe(200);
    const lista = await m.como(a.cookie, 'GET', 'panic');
    expect(lista.estado).toBe(200);
    expect((lista.datos.casos as { id: string }[]).map((x) => x.id)).toEqual([suyo]);
    // El de otra ciudad no existe para él, aunque mande su código.
    expect((await m.como(a.cookie, 'GET', `panic/${ajeno}/chat`)).estado).toBe(404);
    expect(
      (await m.como(a.cookie, 'POST', `panic/${ajeno}/close`, { cierre: 'policia' })).estado,
    ).toBe(404);
    const w = await m.como(a.cookie, 'POST', `panic/${suyo}/chat`, {
      texto: '¿Dónde estás ahora?',
    });
    expect(w.estado, JSON.stringify(w.datos)).toBe(200);
    const chat = await m.como(a.cookie, 'GET', `panic/${suyo}/chat`);
    expect((chat.datos.mensajes as { texto: string }[]).at(-1)?.texto).toBe('¿Dónde estás ahora?');
    expect(
      (await m.como(a.cookie, 'POST', `panic/${suyo}/close`, { cierre: 'sin_querer' })).estado,
    ).toBe(200);
    const f = await m.DB.prepare('SELECT cierre, atendida_por FROM emergencias_viaje WHERE id = ?')
      .bind(suyo)
      .first<{ cierre: string; atendida_por: string }>();
    expect(f?.cierre).toBe('sin_querer');
    expect(f?.atendida_por).toMatch(/gerencia|gerente/i);
    expect((await m.como(a.cookie, 'GET', 'panic')).datos.casos).toHaveLength(0);
  });
});
