import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  avisoOfertaOperacion,
  repartirOperaciones,
  SEGUNDOS_OFERTA_OPERACION,
} from './operaciones';
import { segundosOfertaOperacion } from './tiempoOferta';
import { AVISOS } from './notificaciones';
import { estadoOferta, marcarOfertasEnCampana, textoNoDisponible } from './ofertaNoDisponible';

/**
 * C-OFERTA-NO-DISPONIBLE (8 dic 2026, emergencia en Guayana) — todos los países, Moto, Carro, Envíos y
 * comida. Caso real (viaje d0985277): a Imeldo le llegó «Viaje nuevo: $3.44 · A 8.1 km de ti. Tienes
 * 30 segundos para aceptarlo» a la 1:35:37 p.m.; la oferta venció a la 1:36:07, pasó a otros dos, el
 * tercero la aceptó a la 1:36:52 y el pasajero canceló a la 1:38:28. Él abrió Driver y no vio nada, y
 * su campana seguía diciendo «Tienes 30 segundos». Estas pruebas se vieron en ROJO con el código de
 * antes (aviso sin su viaje ni caducidad, campana sin estado, sin ruta de estado).
 */
afterEach(() => vi.unstubAllGlobals());

type MensajeExpo = { to: string; title: string; data: Record<string, string>; ttl?: number };
function capturarExpo() {
  const lotes: MensajeExpo[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const l = JSON.parse(String(init?.body)) as MensajeExpo[];
      lotes.push(...l);
      return new Response(JSON.stringify({ data: l.map(() => ({ status: 'ok' })) }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return lotes;
}

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };

async function escenario() {
  const expo = capturarExpo();
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 200, porKm: 80, porMinuto: 10, minimo: 300 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  // Imeldo, el más cerca (le llega primero); el otro conductor, un poco más lejos.
  const imeldo = await conductorDeMoto(m, { lat: 25.77, lng: -80.19 }, 'US-FL-MIAMI', 'moto');
  // C-RADIO-OFERTA-PRECIO: dentro de la primera ronda (3 km de Moto), a unos 2,6 km.
  const otro = await conductorDeMoto(m, { lat: 25.785, lng: -80.19 }, 'US-FL-MIAMI', 'moto');
  for (const c of [imeldo, otro])
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, 'android', 'repartidor')",
    )
      .bind(`ExponentPushToken[${c.id}]`, c.id)
      .run();
  await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id IN (?, ?)")
    .bind(imeldo.id, otro.id)
    .run();
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion;
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  const reloj = () => repartirOperaciones(m.extra as unknown as Env, m.DB);
  await reloj();
  return { m, expo, cliente, imeldo, otro, id, reloj };
}

describe('C-OFERTA-NO-DISPONIBLE · el caso de Guayana, de punta a punta', () => {
  it('el aviso lleva su viaje y caduca con la oferta (si llega tarde, no se entrega)', async () => {
    const e = await escenario();
    const aviso = e.expo.find((x) => x.to === `ExponentPushToken[${e.imeldo.id}]`);
    expect(aviso?.data).toMatchObject({ tipo: 'oferta_operacion', operacionId: e.id });
    // C-OFERTA-30-SEGUNDOS: la de Moto dura 30 segundos (tiempoOferta.ts).
    expect(aviso?.ttl).toBe(segundosOfertaOperacion('moto', 'US'));
  });

  it('venció, la tomó otro y el pasajero canceló: su campana y el toque dicen «ya no está disponible» y por qué', async () => {
    const e = await escenario();
    const ofrecidaA = async () =>
      (
        await e.m.DB.prepare(
          "SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
        )
          .bind(e.id)
          .first<{ conductor_id: string }>()
      )?.conductor_id;
    expect(await ofrecidaA()).toBe(e.imeldo.id);
    // Mientras sigue abierta, el toque la deja ver (la hoja de la oferta la muestra).
    const abierta = await e.m.llamar(
      'GET',
      `/datos/conductor/ofertas/${e.id}/estado`,
      undefined,
      e.imeldo.token,
    );
    expect(abierta.datos).toEqual({ disponible: true, tuya: false });
    // Pasan los 30 segundos sin que la acepte: vence y pasa al otro conductor, que la acepta.
    await e.m.DB.prepare(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-1 minute') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await e.m.DB.prepare(
      // C-OFERTA-30-SEGUNDOS: creada 30 s antes de vencer (el texto dice lo que duró la oferta).
      "UPDATE ofertas_operacion SET creada_en = datetime('now', '-90 seconds') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await e.reloj();
    expect(await ofrecidaA()).toBe(e.otro.id);
    expect(await e.otro.paso(e.id, 'aceptar')).toBe(200);
    expect(
      (await e.m.llamar('GET', `/datos/conductor/ofertas/${e.id}/estado`, undefined, e.otro.token))
        .datos,
    ).toEqual({ disponible: true, tuya: true });
    // Y el pasajero cancela.
    expect(
      (
        await e.m.llamar('POST', `/datos/viajes/${e.id}/cancelar`, {}, e.cliente.token, {
          'idempotency-key': 'clave-cancelar-guayana',
        })
      ).estado,
    ).toBe(200);

    // El toque del aviso de Imeldo: no una pantalla vacía, sino el motivo.
    const toque = await e.m.llamar(
      'GET',
      `/datos/conductor/ofertas/${e.id}/estado`,
      undefined,
      e.imeldo.token,
      { 'x-idioma': 'es' },
    );
    expect(toque.datos).toEqual({
      disponible: false,
      motivo: 'vencida',
      titulo: 'Este viaje ya no está disponible',
      cuerpo: 'Pasaron los 30 segundos para aceptarlo y se le ofreció a otro conductor.',
    });
    // Nadie ve el estado de una oferta que no fue suya.
    const ajeno = await e.m.cuenta('repartidor', 'Conductor Ajeno');
    expect(
      (await e.m.llamar('GET', `/datos/conductor/ofertas/${e.id}/estado`, undefined, ajeno.token))
        .datos,
    ).toMatchObject({ disponible: false });

    // Su campana: ya no dice «Tienes 30 segundos», dice que no está disponible y por qué.
    const campana = await e.m.llamar('GET', '/datos/repartidor/avisos', undefined, e.imeldo.token, {
      'x-idioma': 'es',
    });
    const oferta = (campana.datos.avisos as Record<string, unknown>[]).find(
      (a) => a.tipoAviso === 'oferta_operacion',
    );
    expect(oferta).toMatchObject({
      restaurante:
        'Este viaje ya no está disponible. Pasaron los 30 segundos para aceptarlo y se le ofreció a otro conductor.',
      noDisponible: 'vencida',
    });
    expect(String(oferta?.tipo)).toMatch(/· ya no disponible$/);
    expect(String(oferta?.restaurante)).not.toMatch(/Tienes \d+ segundos/);
  });
});

describe('C-OFERTA-NO-DISPONIBLE · la regla', () => {
  const yo = 'yo';
  const ahora = Date.parse('2026-12-08T17:40:00Z');
  const fila = (o: Partial<Parameters<typeof estadoOferta>[0] & object>) => ({
    estado: 'ofrecida',
    expira_en: '2026-12-08 17:41:00',
    estado_general: 'buscando',
    conductor_id: null,
    ...o,
  });

  it('cada motivo', () => {
    expect(estadoOferta(fila({}), yo, ahora)).toEqual({ disponible: true, tuya: false });
    expect(estadoOferta(fila({ expira_en: '2026-12-08 17:39:00' }), yo, ahora)).toEqual({
      disponible: false,
      motivo: 'vencida',
    });
    // La de Guayana: venció para él, aunque después otro la tomó y el pasajero canceló.
    expect(
      estadoOferta(
        fila({ estado: 'vencida', estado_general: 'cancelada', conductor_id: 'otro' }),
        yo,
        ahora,
      ),
    ).toEqual({ disponible: false, motivo: 'vencida' });
    expect(
      estadoOferta(
        fila({ estado: 'retirada', estado_general: 'asignada', conductor_id: 'otro' }),
        yo,
        ahora,
      ),
    ).toEqual({ disponible: false, motivo: 'tomada' });
    expect(
      estadoOferta(fila({ estado: 'retirada', estado_general: 'cancelada' }), yo, ahora),
    ).toEqual({ disponible: false, motivo: 'cancelada' });
    expect(estadoOferta(fila({ estado_general: 'cancelada' }), yo, ahora)).toEqual({
      disponible: false,
      motivo: 'cancelada',
    });
    expect(estadoOferta(fila({ estado: 'rechazada' }), yo, ahora)).toEqual({
      disponible: false,
      motivo: 'rechazada',
    });
    expect(
      estadoOferta(
        fila({ estado: 'aceptada', estado_general: 'asignada', conductor_id: yo }),
        yo,
        ahora,
      ),
    ).toEqual({ disponible: true, tuya: true });
    expect(estadoOferta(null, yo, ahora)).toEqual({ disponible: false, motivo: 'vencida' });
  });

  it('los textos, en los dos idiomas', () => {
    expect(textoNoDisponible('tomada', 'es')).toEqual({
      titulo: 'Este viaje ya no está disponible',
      cuerpo: 'Otro conductor lo aceptó primero.',
    });
    expect(textoNoDisponible('cancelada', 'en')).toEqual({
      titulo: 'This ride is no longer available',
      cuerpo: 'The rider canceled the trip.',
    });
    expect(textoNoDisponible('vencida', 'es', { segundos: 45, comida: true }).titulo).toBe(
      'Esta entrega ya no está disponible',
    );
  });

  it('un aviso viejo (sin su viaje, como el de Imeldo) se reconoce por la hora o, pasado su tiempo, venció', () => {
    const aviso = {
      tipo: 'Viaje nuevo: $3.44',
      titulo: 'Viaje nuevo: $3.44',
      restaurante: 'A 8.1 km de ti. Tienes 30 segundos para aceptarlo en la app.',
      tipoAviso: 'oferta_operacion',
      en: '2026-12-08 17:35:37',
      datos: { tipo: 'oferta_operacion' },
    };
    const segundos = { viaje: 30, comida: 45, clienteFijo: 60 };
    const [porHora] = marcarOfertasEnCampana(
      [aviso],
      {
        viajes: [
          {
            id: 'd0985277',
            creada_en: '2026-12-08 17:35:37',
            estado: 'vencida',
            expira_en: '2026-12-08 17:36:07',
            estado_general: 'cancelada',
            conductor_id: 'otro',
          },
        ],
        comida: [],
      },
      yo,
      'es',
      segundos,
      ahora,
    );
    expect(porHora?.noDisponible).toBe('vencida');
    const [sinFila] = marcarOfertasEnCampana(
      [aviso],
      { viajes: [], comida: [] },
      yo,
      'en',
      segundos,
      ahora,
    );
    expect(sinFila?.restaurante).toBe(
      'This ride is no longer available. The 30 seconds to accept it ran out and it was offered to another driver.',
    );
    // Una oferta recién llegada (dentro de sus 30 s) no se toca.
    const [fresca] = marcarOfertasEnCampana(
      [{ ...aviso, en: '2026-12-08 17:39:50' }],
      { viajes: [], comida: [] },
      yo,
      'es',
      segundos,
      ahora,
    );
    expect(fresca?.noDisponible).toBeUndefined();
  });

  it('la oferta de comida también lleva su pedido y caduca a sus 45 segundos', () => {
    const a = AVISOS.ofertaNueva('es', '$4.00', '2.1', 'pedido-1', 45);
    expect(a.datos).toEqual({ tipo: 'oferta_pedido', pedidoOferta: 'pedido-1' });
    expect(a.vigenciaSegundos).toBe(45);
    const v = avisoOfertaOperacion('es', 'moto', 344, 'USD', 8.1, 'op-1');
    expect(v.datos).toEqual({ tipo: 'oferta_operacion', operacionId: 'op-1' });
    expect(v.vigenciaSegundos).toBe(SEGUNDOS_OFERTA_OPERACION);
  });
});
