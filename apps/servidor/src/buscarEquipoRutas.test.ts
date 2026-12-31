import { describe, expect, it } from 'vitest';
import { TOPE_PERSONAS_EQUIPO, equipoDelLider } from './equipoLider';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';

/**
 * C-EQUIPO-GRANDE-SE-BUSCA (31 dic 2026) — todos los países. Las RUTAS de la búsqueda: quién encuentra a
 * quién. Cada regla se comprobó en rojo quitándola de la ruta.
 */
const ZONA_DOS = 'VE-PRU-ZONADOS';
const TEL_OP = '0414-9990022';

async function zonaDos(m: Mundo) {
  const cols = (await m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>()).results.map(
    (c) => c.name,
  );
  const resto = cols.filter((c) => c !== 'id' && c !== 'nombre').join(', ');
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, ${resto}) SELECT ?, 'Zona Dos', ${resto} FROM zonas WHERE id = ?`,
  )
    .bind(ZONA_DOS, EL_VIGIA.id)
    .run();
}
/** Lo pone en el equipo de ese Gerente en esa zona. */
async function alEquipo(m: Mundo, liderId: string, zona: string, id: string) {
  const e = await m.DB.prepare(
    'SELECT id FROM equipos WHERE lider_id = ? AND zona_id = ? AND activo = 1',
  )
    .bind(liderId, zona)
    .first<{ id: string }>();
  await m.DB.batch([
    m.DB.prepare('DELETE FROM miembros_equipo WHERE usuario_id = ?').bind(id),
    m.DB.prepare('INSERT INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)').bind(
      e?.id,
      id,
    ),
  ]);
  return e!.id;
}
const vehiculo = (m: Mundo, id: string, tipo: string, placa: string) =>
  m.DB.prepare(
    "INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, estado) VALUES (?, ?, ?, 'auto', ?, 'aprobado')",
  )
    .bind(`v-${placa}`, id, tipo, placa)
    .run();
async function buscar(m: Mundo, cookie: string, texto: string, zona?: string) {
  const r = await m.e.m.llamar('POST', '/datos/agent/team/search', { texto }, undefined, {
    cookie,
    ...(zona ? { 'x-divoox-zona': zona } : {}),
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return (r.datos.personas as { nombre: string }[]).map((p) => p.nombre).sort();
}
async function operadorDeMotos(m: Mundo, cookie: string) {
  const lista = await m.como(cookie, 'GET', 'operations');
  const alta = await m.como(cookie, 'POST', 'operations', {
    nombre: 'Rubén Operador',
    telefono: TEL_OP,
    zonaId: lista.datos.ciudades[0].id,
    vehiculo: 'moto',
    pin: PIN_PRUEBA,
  });
  expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: TEL_OP });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  return m.galleta(v.res);
}

describe('C-EQUIPO-GRANDE-SE-BUSCA · las rutas de la búsqueda', () => {
  it('dos Gerentes: cada uno encuentra solo a los suyos, en el panel y en Driver', async () => {
    const m = await mundo();
    await zonaDos(m);
    const a = await m.agente('José Uno');
    const b = await m.agente('Pedro Dos', ZONA_DOS);
    const uno = await m.conductor('Ramón Prueba');
    const dos = await m.conductor('Simón Prueba', 0, ZONA_DOS);
    const equipoA = await alEquipo(m, a.usuarioId, EL_VIGIA.id, uno.id);
    const equipoB = await alEquipo(m, b.usuarioId, ZONA_DOS, dos.id);
    expect(await buscar(m, a.cookie, 'prueba')).toEqual(['Ramón Prueba']);
    expect(await buscar(m, b.cookie, 'prueba')).toEqual(['Simón Prueba']);
    // Driver: la misma persona líder con su sesión; el equipo de otro, 403.
    const lider = await m.e.m.cuenta('repartidor', 'Líder Driver');
    await m.DB.prepare('UPDATE equipos SET lider_id = ? WHERE id = ?')
      .bind(lider.id, equipoA)
      .run();
    const enDriver = (equipo: string, token: string) =>
      m.e.m.llamar(
        'POST',
        '/datos/repartidor/mi-equipo/buscar',
        { texto: 'prueba', equipo },
        token,
      );
    const suyo = await enDriver(equipoA, lider.token);
    expect(suyo.datos.personas.map((p: { nombre: string }) => p.nombre)).toEqual(['Ramón Prueba']);
    expect((await enDriver(equipoB, lider.token)).estado).toBe(403);
    expect((await enDriver(equipoA, uno.token)).estado).toBe(403);
  });

  it('el Gerente de Operaciones de motos no encuentra un carro, y su filtro no toca la vista del Gerente', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('José Martínez');
    const moto = await m.conductor('Luis Prueba');
    const carro = await m.conductor('Pedro Prueba');
    await vehiculo(m, moto.id, 'moto', 'AA001');
    await vehiculo(m, carro.id, 'carro', 'AA002');
    for (const x of [moto, carro]) await alEquipo(m, a.usuarioId, EL_VIGIA.id, x.id);
    const op = await operadorDeMotos(m, a.cookie);
    expect(await buscar(m, op, 'prueba')).toEqual(['Luis Prueba']);
    expect(await buscar(m, op, 'aa002')).toEqual([]);
    expect(await buscar(m, a.cookie, 'prueba')).toEqual(['Luis Prueba', 'Pedro Prueba']);
    const suya = await m.como(op, 'GET', 'team');
    expect(suya.datos.equipo.personas).toHaveLength(1);
    // Dentro del minuto, la vista guardada sigue siendo la de todo el equipo.
    const guardada = await equipoDelLider(m.DB, a.usuarioId, undefined, null, EL_VIGIA.id);
    expect(guardada?.personas).toHaveLength(2);
  });

  it('sin cargo activo no encuentra a nadie', async () => {
    const m = await mundo();
    const a = await m.agente('José Martínez');
    const c = await m.conductor('Luis Prueba');
    await alEquipo(m, a.usuarioId, EL_VIGIA.id, c.id);
    expect(await buscar(m, a.cookie, 'prueba')).toEqual(['Luis Prueba']);
    await m.DB.prepare("UPDATE gerentes_zona SET fin_en = datetime('now') WHERE usuario_id = ?")
      .bind(a.usuarioId)
      .run();
    expect(await buscar(m, a.cookie, 'prueba')).toEqual([]);
  });

  it('el Gerente de dos zonas busca en la zona que está mirando', async () => {
    const m = await mundo();
    await zonaDos(m);
    const a = await m.agente('José Martínez');
    const cargo = await m.DB.prepare('SELECT id FROM gerentes_zona WHERE usuario_id = ?')
      .bind(a.usuarioId)
      .first<{ id: string }>();
    expect(
      (await m.admin('POST', `gerentes-zona/${cargo?.id}/zonas`, { zonaId: ZONA_DOS })).estado,
    ).toBe(201);
    const uno = await m.conductor('Ramón Prueba');
    const dos = await m.conductor('Simón Prueba', 0, ZONA_DOS);
    await alEquipo(m, a.usuarioId, EL_VIGIA.id, uno.id);
    await alEquipo(m, a.usuarioId, ZONA_DOS, dos.id);
    expect(await buscar(m, a.cookie, 'prueba', EL_VIGIA.id)).toEqual(['Ramón Prueba']);
    expect(await buscar(m, a.cookie, 'prueba', ZONA_DOS)).toEqual(['Simón Prueba']);
  });

  it('en un equipo grande, los totales del Gerente de Operaciones son los de su tipo de vehículo', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('José Martínez');
    const carro = await m.conductor('Pedro Prueba');
    await vehiculo(m, carro.id, 'carro', 'AA002');
    const equipo = await alEquipo(m, a.usuarioId, EL_VIGIA.id, carro.id);
    const lote: D1PreparedStatement[] = [];
    for (let i = 0; i < TOPE_PERSONAS_EQUIPO + 10; i++) {
      const id = `g-${i}`;
      lote.push(
        m.DB.prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id) VALUES (?, ?, ?, 'repartidor', 'x', ?)",
        ).bind(id, `${id}@ejemplo.com`, `Persona ${i}`, EL_VIGIA.id),
        m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)').bind(
          id,
          equipo,
        ),
      );
    }
    await m.DB.batch(lote);
    const op = await operadorDeMotos(m, a.cookie);
    const total = async (cookie: string) =>
      (await m.como(cookie, 'GET', 'team')).datos.equipo.contadores.registrados;
    expect(await total(a.cookie)).toBe(TOPE_PERSONAS_EQUIPO + 11);
    // Quien no tiene vehículo todavía también le sale; el carro no.
    expect(await total(op)).toBe(TOPE_PERSONAS_EQUIPO + 10);
  });
});
