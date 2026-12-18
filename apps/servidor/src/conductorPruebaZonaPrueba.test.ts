import { describe, expect, it } from 'vitest';
import type { Env } from './env';
import { repartirOperaciones } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { quitarPruebaConReales } from './pruebaSinReales';

/**
 * C-CONDUCTOR-PRUEBA-ZONA-PRUEBA (18 dic 2026, Gerencia por orden de Richard; excepción del congelamiento en
 * docs/autorizaciones/2026-12-18-conductor-prueba-zona-prueba.md) — todos los países, solo servidor.
 * Apple pide un video en iPhone físico de un conductor que trabaja. El equipo puede pasar a una cuenta ya
 * MARCADA como de prueba a una zona interna de pruebas («Novi (pruebas)»), que en producción el registro y
 * el panel esconden; a una cuenta real le responde 403. Y una cuenta de prueba en zona de prueba nunca
 * recibe ni ve viajes ni pedidos reales. Cada prueba se vio en ROJO reintroduciendo el fallo (ver el candado).
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino' };

async function enProduccion() {
  const m = mundo({}, { host: 'divoox.com' });
  const admin = await m.cuenta('admin', 'Soporte Total');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('US-MI-PRUEBAS', 'Novi (pruebas)', 'US', 'USD', 'America/Detroit', 42.48, -83.47, 20, 1)`,
  ).run();
  const conductor = async (nombre: string, esPrueba: boolean) => {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
      .bind(esPrueba ? 1 : 0, c.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, 'US-FL-MIAMI') ON CONFLICT(usuario_id) DO UPDATE SET zona_id = 'US-FL-MIAMI'",
    )
      .bind(c.id)
      .run();
    return c;
  };
  const ciudad = (id: string, zonaId: string) =>
    m.llamar(
      'PUT',
      `/datos/admin/conductores/${id}/ciudad`,
      { zonaId, motivo: 'Video de Apple', cambioPais: true },
      admin.token,
    );
  const destinos = async (id: string) =>
    (
      (
        await m.llamar(
          'GET',
          `/datos/admin/conductores/${id}/ciudades-destino`,
          undefined,
          admin.token,
        )
      ).datos.ciudades as { id: string }[]
    ).map((x) => x.id);
  return { m, admin, conductor, ciudad, destinos };
}

describe('C-CONDUCTOR-PRUEBA-ZONA-PRUEBA · el equipo pasa a una cuenta de prueba a la zona de pruebas', () => {
  it('una cuenta MARCADA como de prueba entra a «Novi (pruebas)» en producción y queda en la auditoría', async () => {
    const e = await enProduccion();
    const c = await e.conductor('Conductor de Prueba', true);
    expect(await e.destinos(c.id)).toContain('US-MI-PRUEBAS');
    const r = await e.ciudad(c.id, 'US-MI-PRUEBAS');
    expect(r.estado).toBe(200);
    const fila = await e.m.DB.prepare(
      'SELECT u.zona_id AS uz, r.zona_id AS rz FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?',
    )
      .bind(c.id)
      .first<{ uz: string; rz: string }>();
    expect(fila).toEqual({ uz: 'US-MI-PRUEBAS', rz: 'US-MI-PRUEBAS' });
    const a = await e.m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'conductor.ciudad' AND objeto = ?",
    )
      .bind(`conductor:${c.id}`)
      .first<{ actor_id: string; despues_json: string }>();
    expect(a?.actor_id).toBe(e.admin.id);
    expect(JSON.parse(a!.despues_json)).toMatchObject({ zonaId: 'US-MI-PRUEBAS' });
  });

  it('una cuenta REAL: 403, no se la ofrece la lista y no se mueve nada', async () => {
    const e = await enProduccion();
    const c = await e.conductor('Conductor Real', false);
    expect(await e.destinos(c.id)).not.toContain('US-MI-PRUEBAS');
    const r = await e.ciudad(c.id, 'US-MI-PRUEBAS');
    expect(r.estado).toBe(403);
    const fila = await e.m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ zona_id: string }>();
    expect(fila?.zona_id).toBe('US-FL-MIAMI');
    const a = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'conductor.ciudad' AND objeto = ?",
    )
      .bind(`conductor:${c.id}`)
      .first<{ n: number }>();
    expect(Number(a?.n)).toBe(0);
  });
});

describe('C-CONDUCTOR-PRUEBA-ZONA-PRUEBA · una cuenta de prueba en zona de prueba nunca recibe viajes reales', () => {
  async function escenario(
    clienteEsPrueba: boolean,
    conductorEsPrueba: boolean,
    zonaDePrueba = true,
  ) {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/carro/zonas/${ZONA}`,
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'carro',
        zona: ZONA,
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
        motivo: 'Tarifa de prueba',
      },
      admin.token,
    );
    const cond = await conductorDeMoto(m, ORIGEN, ZONA, 'carro');
    await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
      .bind(clienteEsPrueba ? 1 : 0, cliente.id)
      .run();
    await m.DB.prepare('UPDATE usuarios SET es_prueba = ? WHERE id = ?')
      .bind(conductorEsPrueba ? 1 : 0, cond.id)
      .run();
    // La zona de pruebas lo es desde antes de pedir: así el reparto de ESTE viaje ya la ve como tal.
    if (zonaDePrueba)
      await m.DB.prepare("UPDATE zonas SET nombre = 'Miami (pruebas)' WHERE id = ?")
        .bind(ZONA)
        .run();
    const rc = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    const cot = rc.datos.cotizacion;
    const pedido = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    const viaje = pedido.datos.viaje.id as string;
    // El reparto corre al pedir y otra vez aquí: «recibió» = le abrió una oferta de ESE viaje.
    const recibio = async () => {
      await repartirOperaciones(m.extra as unknown as Env, m.DB);
      const f = await m.DB.prepare(
        'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
      )
        .bind(viaje, cond.id)
        .first<{ n: number }>();
      return Number(f?.n) > 0;
    };
    return { m, cond, viaje, recibio, cliente, cot };
  }

  it('conductor de prueba en zona de prueba + cliente REAL: no es candidato', async () => {
    const e = await escenario(false, true);
    expect(await e.recibio()).toBe(false);
  });

  it('conductor de prueba en zona de prueba + cliente de PRUEBA: sí es candidato (el video de Apple)', async () => {
    const e = await escenario(true, true);
    expect(await e.recibio()).toBe(true);
  });

  it('no cambia nada fuera de ese caso: conductor real, o zona real, reciben como siempre', async () => {
    expect(await (await escenario(false, false)).recibio()).toBe(true);
    const e = await escenario(false, true, false);
    expect(await e.recibio()).toBe(true);
  });

  it('el reparto de comida usa la misma regla (quitarPruebaConReales)', async () => {
    const e = await escenario(false, true);
    const real = await e.m.cuenta('cliente', 'Cliente Real');
    const prueba = await e.m.cuenta('cliente', 'Cliente Prueba');
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    const otro = await e.m.cuenta('repartidor', 'Repartidor Real');
    const lista = [{ id: e.cond.id }, { id: otro.id }];
    expect(await quitarPruebaConReales(e.m.DB, ZONA, real.id, lista)).toEqual([{ id: otro.id }]);
    expect(await quitarPruebaConReales(e.m.DB, ZONA, prueba.id, lista)).toEqual(lista);
    expect(await quitarPruebaConReales(e.m.DB, 'US-FL-ORLANDO', real.id, lista)).toEqual(lista);
  });

  it('el viaje directo con código no lo salta: a un cliente real no le sale el conductor de prueba', async () => {
    const e = await escenario(false, true);
    await e.m.DB.prepare("UPDATE repartidores SET codigo = 'US-MIA-000428' WHERE usuario_id = ?")
      .bind(e.cond.id)
      .run();
    const buscar = (token: string, cotId: string) =>
      e.m.llamar(
        'GET',
        `/datos/viajes/conductor-directo?codigo=0428&cotizacionId=${cotId}`,
        undefined,
        token,
      );
    expect((await buscar(e.cliente.token, e.cot.id)).estado).toBe(404);
    // Con un cliente de prueba sí aparece (el video de Apple).
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(e.cliente.id).run();
    expect((await buscar(e.cliente.token, e.cot.id)).estado).toBe(200);
  });

  it('el conductor de confianza (preferido) tampoco lo salta: un cliente real no le abre oferta exclusiva', async () => {
    const e = await escenario(false, true);
    await e.m.DB.prepare('UPDATE viajes SET conductor_preferido_id = ? WHERE operacion_id = ?')
      .bind(e.cond.id, e.viaje)
      .run();
    expect(await e.recibio()).toBe(false);
  });
});
