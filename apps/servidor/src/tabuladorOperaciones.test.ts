import { describe, expect, it } from 'vitest';
import { mundo, PIN_PRUEBA } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';

async function escenario() {
  const m = await mundo();
  await m.ciudad();
  const a = await m.agente();
  const telefono = '0414-9990022';
  const r = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Operaciones De Ejemplo',
    telefono,
    zonaId: EL_VIGIA.id,
    parteBp: 1000,
    pin: PIN_PRUEBA,
  });
  expect(r.estado).toBe(201);
  const id = r.datos.id as string;
  const cookie = await m.sesionCelular(telefono);
  const conceder = (valor = a.id + ':' + EL_VIGIA.id) =>
    m.DB.prepare('INSERT OR REPLACE INTO config (clave,valor) VALUES (?,?)')
      .bind('tabulador_operaciones:' + id, valor)
      .run();
  const leer = () => m.como(cookie, 'GET', 'tabulador');
  const guardar = (zona = EL_VIGIA.id) =>
    m.como(cookie, 'POST', 'tabulador/propuestas', {
      zona,
      servicio: 'moto',
      lugar: 'Sector norte',
      precio: 150,
    });
  return { m, a, id, cookie, conceder, leer, guardar };
}

describe('C-TABULADOR-OPERACIONES', () => {
  it('solo la sesión individual autorizada ve la zona y puede proponer con firma propia', async () => {
    const { m, a, cookie, conceder, leer, guardar } = await escenario();
    expect((await leer()).estado).toBe(403);
    expect((await guardar()).estado).toBe(403);
    await conceder();
    expect((await m.como(cookie, 'GET', 'me')).datos.agente.permisos['tabulador.zona']).toBe(true);
    expect((await m.como(a.cookie, 'GET', 'tabulador')).estado).toBe(403);
    const r = await leer();
    expect(r.estado).toBe(200);
    expect(r.datos.zonas).toMatchObject([{ zona: { id: EL_VIGIA.id } }]);
    expect(r.datos.zonas[0]).not.toHaveProperty('propuestas');
    expect((await guardar('OTRA')).estado).toBe(403);
    expect(
      (
        await m.e.m.llamar('GET', '/datos/agent/tabulador', undefined, undefined, {
          cookie,
          'x-divoox-zona': 'OTRA',
        })
      ).estado,
    ).toBe(403);
    expect((await guardar()).estado).toBe(409);
    for (const idRuta of ['ruta1', 'ruta2']) {
      await m.DB.prepare(
        "INSERT INTO rutas_precio_zona(id,zona_id,servicio_id,moneda,hasta_lat,hasta_lng,hasta_radio_km,hasta_nombre,precio) VALUES (?,?,'moto','USD',?,?,0.8,'Sector norte',390)",
      )
        .bind(idRuta, EL_VIGIA.id, EL_VIGIA.lat, EL_VIGIA.lng)
        .run();
    }
    expect((await guardar()).estado).toBe(409);
    await conceder('');
    expect((await guardar()).estado).toBe(403);
    expect((await leer()).estado).toBe(403);
  });
  it('actualiza una ruta existente dentro de rango sin modificar las otras rutas', async () => {
    const { m, a, cookie, id, conceder } = await escenario();
    const zona = EL_VIGIA.id;
    await m.admin('PUT', 'servicios/moto', { estado: 'disponible' });
    await m.admin('PUT', 'servicios/moto/zonas/' + zona, { estado: 'disponible' });
    const tarifa = await m.admin('POST', 'viajes/tarifas', {
      servicio: 'moto',
      zona,
      tarifa: { base: 150, porKm: 60, porMinuto: 12, minimo: 400 },
      motivo: 'Prueba de ruta existente',
    });
    expect(tarifa.estado, JSON.stringify(tarifa.datos)).toBe(201);
    await conceder();
    for (const lugar of ['Sector norte', 'Sector sur']) {
      await m.DB.prepare(
        "INSERT INTO rutas_precio_zona(id,zona_id,servicio_id,moneda,hasta_lat,hasta_lng,hasta_radio_km,hasta_nombre,precio) VALUES (?,?,'moto','USD',?,?,0.8,?,390)",
      )
        .bind(lugar, zona, EL_VIGIA.lat + 0.01, EL_VIGIA.lng, lugar)
        .run();
    }
    const r = await m.como(cookie, 'POST', 'tabulador/propuestas', {
      zona,
      servicio: 'moto',
      lugar: 'Sector norte',
      precio: 410,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.propuesta).toMatchObject({
      estado: 'aplicada',
      rutaNueva: false,
      precioAnterior: 390,
      precio: 410,
    });
    const aud = await m.DB.prepare('SELECT despues_json FROM auditoria_admin WHERE objeto=?')
      .bind('tabulador:' + r.datos.propuesta.id)
      .first<{ despues_json: string }>();
    expect(JSON.parse(aud!.despues_json)).toMatchObject({
      rol: 'operaciones',
      titular_id: a.usuarioId,
      operador_id: id,
      propuesta_por: 'operaciones:' + id,
    });
    const modificado = await m.como(cookie, 'POST', 'tabulador/propuestas', {
      zona,
      servicio: 'moto',
      lugar: 'Sector norte',
      precio: 420,
      lat: 0,
      lng: 0,
      grupo: 'Otro',
    });
    expect([400, 422]).toContain(modificado.estado);
    const { results } = await m.DB.prepare(
      "SELECT id,precio,actualizada_por FROM rutas_precio_zona WHERE zona_id=? AND id IN ('Sector norte','Sector sur') ORDER BY id",
    )
      .bind(zona)
      .all();
    expect(results).toEqual([
      { id: 'Sector norte', precio: 410, actualizada_por: 'operaciones:' + id },
      { id: 'Sector sur', precio: 390, actualizada_por: null },
    ]);
  });
  it('rechaza concesiones transferidas, zona ajena o inactiva y gerencia terminada', async () => {
    const { m, a, conceder, guardar, leer } = await escenario();
    await conceder('otro:' + EL_VIGIA.id);
    expect((await leer()).estado).toBe(403);
    await conceder(a.id + ':OTRA');
    expect((await guardar()).estado).toBe(403);
    await conceder();
    await m.DB.prepare('UPDATE zonas SET activa=0 WHERE id=?').bind(EL_VIGIA.id).run();
    expect((await guardar()).estado).toBe(403);
    await m.DB.prepare('UPDATE zonas SET activa=1 WHERE id=?').bind(EL_VIGIA.id).run();
    await m.DB.prepare("UPDATE gerentes_zona SET fin_en=datetime('now') WHERE usuario_id=?")
      .bind(a.usuarioId)
      .run();
    expect((await leer()).estado).toBe(403);
  });
});
