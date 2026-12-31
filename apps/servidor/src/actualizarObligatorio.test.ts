import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { pasaLaMadrugada } from './pruebas/madrugada';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { repartirOperaciones } from './operaciones';
import { conductoresConAppVieja, situacionConductor } from './appVieja';

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026, orden de Richard por Gerencia: «Amazon, Instacart,
 * DoorDash no te dejan trabajar hasta que actualices»). Con la mínima de Driver puesta en
 * Configuración: no se conecta, no recibe nada nuevo, y lo que lleva en curso sigue hasta terminar.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const VIEJA = 'repartidor/0.1.103 android';
const NUEVA = 'repartidor/0.1.115 android';

async function escenario() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok', id: 't' })) });
    }
    return new Response('{}', { status: 200 });
  });
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  // C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): del reparto solo saca la crítica; de la puerta, las dos.
  const minima = async (v: string | null, critica = false) => {
    const r = await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: v ? '0.1.115' : null, minima: v, critica, confirmar: true },
      admin.token,
    );
    await pasaLaMadrugada(m.DB);
    return r;
  };
  const telefono = (id: string, version: string) =>
    m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version) VALUES (?, ?, 'android', 1, 'repartidor', ?)",
    )
      .bind(`ExponentPushToken[${id}]`, id, version)
      .run();
  const pedirViaje = async () => {
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    return (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
  };
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  return { m, admin, minima, telefono, pedirViaje, env };
}

describe('C-ACTUALIZAR-OBLIGATORIO · una Driver vieja no trabaja hasta actualizar', () => {
  it('por debajo de la mínima no se conecta (426, con el mensaje de actualizar); al día, sí', async () => {
    const { m, minima } = await escenario();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.token);
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-1 day')").run();
    expect((await minima('0.1.110')).estado).toBe(200);
    const vieja = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      { 'x-tumbite-app': VIEJA, 'x-idioma': 'es' },
    );
    expect(vieja.estado).toBe(426);
    expect(JSON.stringify(vieja.datos)).toContain('Actualízala desde Google Play');
    const vieEn = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      { 'x-tumbite-app': VIEJA, 'x-idioma': 'en' },
    );
    expect(JSON.stringify(vieEn.datos)).toContain('Update it from Google Play');
    // Desconectarse sí, siempre.
    expect(
      (
        await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.token, {
          'x-tumbite-app': VIEJA,
        })
      ).estado,
    ).toBe(200);
    const nueva = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      { 'x-tumbite-app': NUEVA },
    );
    expect(nueva.estado).toBe(200);
  });

  it('sin mínima puesta nada cambia: la versión vieja se conecta', async () => {
    const { m } = await escenario();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      { 'x-tumbite-app': VIEJA },
    );
    expect(r.estado).toBe(200);
  });

  it('con una mínima crítica, el despacho no le ofrece un viaje nuevo a la Driver vieja; va al que está al día', async () => {
    const { m, minima, telefono, pedirViaje, env } = await escenario();
    const viejo = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const alDia = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 0.018, lng: ORIGEN.lng },
      'US-FL-MIAMI',
      'carro',
    );
    await telefono(viejo.id, '0.1.103');
    await telefono(alDia.id, '0.1.115');
    await minima('0.1.110', true);
    expect([...(await conductoresConAppVieja(m.DB, env))]).toEqual([viejo.id]);
    const id = await pedirViaje();
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(id).run();
    await repartirOperaciones(env, m.DB);
    const o = await m.DB.prepare(
      "SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
    )
      .bind(id)
      .first<{ conductor_id: string }>();
    expect(o?.conductor_id).toBe(alDia.id);
  });

  it('el viaje en curso sigue: la app sabe que tiene trabajo y espera a que termine', async () => {
    const { m, minima, telefono, pedirViaje } = await escenario();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await telefono(c.id, '0.1.103');
    const id = await pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    expect((await situacionConductor(m.DB, c.id)).trabajando).toBe(true);
    await minima('0.1.110');
    const r = await m.llamar('GET', '/datos/conductor/trabajo-en-curso', undefined, c.token, {
      'x-tumbite-app': VIEJA,
    });
    expect(r.datos).toMatchObject({ enCurso: true, trabajando: true });
    // Con la versión vieja, los pasos del viaje en curso siguen funcionando.
    expect(await c.paso(id, 'llegue')).toBe(200);
  });
});
