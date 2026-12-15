import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARADAS_MAXIMAS_ABSOLUTO } from '@tumbite/compartido';
import { olvidarPaisesDePuntos } from './destinoEnElPais';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';
import type { Env } from './env';
import { avisarPorHorasPorTerminar } from './porHoras';
import { cobroEnManoDeViaje } from './rutas/tasasReferencia';

/**
 * C-POR-HORAS (14 dic 2026, aprobado por Richard) — todos los países; se enciende en El Vigía. El
 * cliente pide un carro con conductor por horas enteras (de 1 a 8), con precio cerrado al pedir:
 * paradas y kilómetros dentro de la ciudad incluidos, «Agregar 1 hora» desde el viaje con su precio a
 * la vista, aviso a los 15 minutos del final y, si se pasa sin agregar, 5 minutos de cortesía y luego
 * por minuto. Solo lo reciben los conductores con la app que sabe mostrarlo.
 */
const ORIGEN = { lat: EL_VIGIA.lat, lng: EL_VIGIA.lng, direccion: 'Calle de ejemplo, entrada' };
const PARADA = {
  lat: EL_VIGIA.lat + 0.01,
  lng: EL_VIGIA.lng + 0.01,
  direccion: 'Avenida de ejemplo',
};
const FUERA = { lat: 10.4806, lng: -66.9036, direccion: 'Otra ciudad' };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800 };
const GANANCIA_DIA = 1200;
const GANANCIA_NOCHE = 1400;

beforeEach(() => {
  olvidarPaisesDePuntos();
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'VE', types: ['country'] }] }],
      });
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

type Precios = {
  dia: { conductor: number; cliente: number };
  noche: { conductor: number; cliente: number };
};

async function escenario(m: Mundo, opciones: { encendido?: boolean; appNueva?: boolean } = {}) {
  const e = m.e.m;
  const admin = m.e.admin;
  expect((await m.ciudad()).estado).toBe(200);
  const gerente = await m.agente('Gerente Ejemplo');
  expect((await m.fondo(gerente.id, 40_000)).estado).toBe(200);
  const cliente = await e.cuenta('cliente', 'Ana Pasajera');
  await e.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await e.llamar(
    'PUT',
    `/datos/admin/servicios/carro/zonas/${EL_VIGIA.id}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await e.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'carro', zona: EL_VIGIA.id, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado, JSON.stringify(t.datos)).toBeLessThan(300);
  const ph = await e.llamar(
    'PUT',
    `/datos/admin/viajes/por-horas/${EL_VIGIA.id}/carro`,
    {
      activo: opciones.encendido ?? true,
      gananciaDia: GANANCIA_DIA,
      gananciaNoche: GANANCIA_NOCHE,
    },
    admin.token,
  );
  expect(ph.estado, JSON.stringify(ph.datos)).toBe(200);
  // El panel lee la tarifa de la ciudad con lo que paga el cliente (la ruta fija gana a la ficha).
  const panel = await e.llamar(
    'GET',
    `/datos/admin/viajes/por-horas?zona=${EL_VIGIA.id}`,
    undefined,
    admin.token,
  );
  expect(panel.estado, JSON.stringify(panel.datos)).toBe(200);
  expect(
    (panel.datos.tarifas as { servicio: string; gananciaDia: number }[]).find(
      (x) => x.servicio === 'carro',
    )?.gananciaDia,
  ).toBe(GANANCIA_DIA);
  const c = await conductorDeMoto(e, ORIGEN, EL_VIGIA.id, 'carro');
  await e.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
    .bind('+584147770123', '584147770123', c.id)
    .run();
  expect(
    (await m.como(gerente.cookie, 'POST', 'drivers/find', { telefono: '0414-7770123' })).estado,
  ).toBe(200);
  const venta = await m.como(gerente.cookie, 'POST', 'sales', {
    conductorId: c.id,
    monto: 5_000,
    idem: `venta-ph-${Math.random().toString(36).slice(2, 12)}`,
  });
  expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
  const opcionesPorHoras = async () =>
    e.llamar(
      'GET',
      `/datos/viajes/por-horas/opciones?lat=${ORIGEN.lat}&lng=${ORIGEN.lng}&servicio=carro`,
      undefined,
      cliente.token,
    );
  const cotizar = (horas: number, extra: object = {}) =>
    e.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'carro',
        origen: ORIGEN,
        destino: ORIGEN,
        tarifaServicio: true,
        porHoras: { horas },
        ...extra,
      },
      cliente.token,
    );
  /** Las ofertas del conductor, con o sin la app que sabe mostrar «Por horas». */
  const ofertas = async (conFuncion: boolean) => {
    const r = await e.crudo('/datos/conductor/operaciones/ofertas', {
      headers: {
        authorization: `Bearer ${c.token}`,
        ...(conFuncion ? { 'x-funciones': 'por-horas' } : {}),
      },
    });
    return (await r.json()) as {
      ofertas: {
        operacionId: string;
        gananciaCentavos: number;
        porHoras: { horas: number } | null;
      }[];
    };
  };
  const leer = (id: string) =>
    e.DB.prepare(
      `SELECT v.estado, q.total, v.total_final_centavos AS final, ph.horas, ph.horas_agregadas,
              ph.extra_minutos, ph.extra_cliente
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         JOIN viajes_por_horas ph ON ph.operacion_id = v.operacion_id
        WHERE v.operacion_id = ?`,
    )
      .bind(id)
      .first<{
        estado: string;
        total: number;
        final: number | null;
        horas: number;
        horas_agregadas: number;
        extra_minutos: number | null;
        extra_cliente: number | null;
      }>();
  const pin = async (id: string) =>
    (
      await e.DB.prepare('SELECT pin_recogida AS pin FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ pin: string }>()
    )?.pin;
  // La app nueva de Driver lo dice al buscar ofertas (antes de que nazca el viaje).
  if (opciones.appNueva ?? true) await ofertas(true);
  return { e, admin, cliente, conductor: c, opcionesPorHoras, cotizar, ofertas, leer, pin };
}

/** El precio de una hora en la franja de ahora en la ciudad (día o noche). */
function deAhora(precios: Precios, franja: 'dia' | 'noche') {
  return franja === 'noche' ? precios.noche : precios.dia;
}

describe('C-POR-HORAS: carro por horas en El Vigía, de punta a punta', () => {
  it('cotiza a precio cerrado por horas, con el servicio de Divoox de la ciudad', async () => {
    const s = await escenario(await mundo());
    const op = await s.opcionesPorHoras();
    expect(op.estado, JSON.stringify(op.datos)).toBe(200);
    const o = op.datos.porHoras as {
      disponible: boolean;
      precios: Precios;
      franjaAhora: 'dia' | 'noche';
      horasMax: number;
    };
    expect(o.disponible).toBe(true);
    expect(o.horasMax).toBe(8);
    expect(o.precios.dia.conductor).toBe(GANANCIA_DIA);
    expect(o.precios.noche.conductor).toBe(GANANCIA_NOCHE);
    expect(o.precios.dia.cliente).toBeGreaterThan(GANANCIA_DIA);
    const cot = await s.cotizar(2);
    expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
    const q = cot.datos.cotizacion as { total: number; porHoras: { horas: number } };
    expect(q.porHoras.horas).toBe(2);
    // Las dos horas empiezan ahora: si ninguna cruza a otra franja, es 2 × el precio de ahora.
    const unaHora = deAhora(o.precios, o.franjaAhora).cliente;
    const otra = deAhora(o.precios, o.franjaAhora === 'dia' ? 'noche' : 'dia').cliente;
    expect([2 * unaHora, unaHora + otra]).toContain(q.total);
  });

  it('se niega fuera de las reglas: más de 8 horas, programado, con tarjeta, apagado o paradas fuera de la ciudad', async () => {
    const s = await escenario(await mundo());
    expect((await s.cotizar(9)).estado).toBe(400);
    expect((await s.cotizar(0)).estado).toBe(400);
    expect((await s.cotizar(2, { paradas: [FUERA] })).estado).toBe(422);
    const cot = (await s.cotizar(2)).datos.cotizacion as { id: string };
    const tarjeta = await s.e.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'tarjeta' },
      s.cliente.token,
    );
    expect(tarjeta.estado).toBeGreaterThanOrEqual(400);
    const apagado = await escenario(await mundo(), { encendido: false });
    expect((await apagado.opcionesPorHoras()).datos.porHoras).toBeNull();
    expect((await apagado.cotizar(2)).estado).toBe(409);
  });

  it('solo le llega al conductor con la app nueva, con «Ganas» por las horas; cobra al subir, agrega hora, paradas sin cambiar precio y tiempo extra al cerrar', async () => {
    const s = await escenario(await mundo());
    const cot = (await s.cotizar(2)).datos.cotizacion as {
      id: string;
      total: number;
      tarifaServicio: number;
    };
    const r = await s.e.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      s.cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.viaje.id as string;

    const oferta = (await s.ofertas(true)).ofertas.find((o) => o.operacionId === id);
    expect(oferta?.porHoras).toEqual({ horas: 2 });
    // Gana lo suyo por las horas: el total menos el servicio de Divoox.
    expect(oferta?.gananciaCentavos).toBe(cot.total - cot.tarifaServicio);

    const c = s.conductor;
    expect(await c.paso(id, 'aceptar')).toBe(200);
    expect(await c.paso(id, 'llegue')).toBe(200);
    // En efectivo se cobra al subir: sin «Cobré en efectivo» no arranca.
    expect(await c.paso(id, 'iniciar', { pin: await s.pin(id) })).toBe(409);
    expect(await c.paso(id, 'iniciar', { pin: await s.pin(id), efectivoCobrado: true })).toBe(200);

    // Lo cobró al subir: durante el servicio ya no tiene nada que cobrar en mano (nunca dos veces).
    const enMano = async () =>
      (await s.e.llamar('GET', '/datos/conductor/operaciones/actual', undefined, c.token)).datos
        .operacion.cobrar_en_mano as number;
    expect(await enMano()).toBe(0);
    // Y al cliente tampoco se le vuelve a pedir.
    expect(
      (await s.e.llamar('GET', '/datos/viajes/actual', undefined, s.cliente.token)).datos.viaje
        .pagadoAlSubir,
    ).toBe(cot.total);
    expect(
      (await s.e.llamar('GET', '/datos/viajes/actual', undefined, s.cliente.token)).datos.viaje
        .enMano?.monto,
    ).toBe(0);

    // El cliente ve su reloj.
    const actual = await s.e.llamar('GET', `/datos/viajes/${id}`, undefined, s.cliente.token);
    const vivo = actual.datos.viaje.porHoras as {
      horasTotales: number;
      agregarHora: { cliente: number } | null;
      reloj: { restanteS: number };
    };
    expect(vivo.horasTotales).toBe(2);
    // Por horas, el pasajero puede tener cinco paradas pendientes a la vez (no las del país).
    expect(actual.datos.viaje.paradasMaximas).toBe(PARADAS_MAXIMAS_ABSOLUTO);
    expect((await s.cotizar(2)).datos.cotizacion.paradasMaximas).toBe(PARADAS_MAXIMAS_ABSOLUTO);
    expect(vivo.reloj.restanteS).toBeGreaterThan(7000);
    expect(vivo.agregarHora?.cliente).toBeGreaterThan(0);

    // Paradas dentro de la ciudad: el precio no cambia. Fuera de la ciudad: no se puede.
    const fuera = await s.e.llamar(
      'POST',
      `/datos/viajes/${id}/paradas`,
      { paradas: [FUERA], confirmar: true },
      s.cliente.token,
    );
    expect(fuera.estado).toBe(422);
    const dentro = await s.e.llamar(
      'POST',
      `/datos/viajes/${id}/paradas`,
      { paradas: [PARADA], confirmar: true, totalVisto: cot.total },
      s.cliente.token,
    );
    expect(dentro.estado, JSON.stringify(dentro.datos)).toBe(200);
    expect((await s.leer(id))?.total).toBe(cot.total);
    // La parada se hace como cualquier otra.
    for (const paso of ['llegue', 'seguir'])
      await s.e.llamar('POST', `/datos/conductor/operaciones/${id}/paradas/1/${paso}`, {}, c.token);

    // «Agregar 1 hora» con el precio a la vista (el total nuevo que vio): si cambió, no se agrega.
    const hora = vivo.agregarHora?.cliente ?? 0;
    const mal = await s.e.llamar(
      'POST',
      `/datos/viajes/${id}/por-horas/agregar`,
      { totalVisto: cot.total + hora + 1 },
      s.cliente.token,
    );
    expect(mal.estado).toBe(409);
    const mas = await s.e.llamar(
      'POST',
      `/datos/viajes/${id}/por-horas/agregar`,
      { totalVisto: cot.total + hora },
      s.cliente.token,
    );
    expect(mas.estado, JSON.stringify(mas.datos)).toBe(200);
    expect(mas.datos.horasTotales).toBe(3);
    expect(mas.datos.totalNuevo).toBe(cot.total + hora);
    const tras = await s.leer(id);
    expect(tras?.horas_agregadas).toBe(1);
    expect(tras?.total).toBe(cot.total + hora);
    // La hora agregada sí la cobra en mano (y solo ella).
    expect(await enMano()).toBe(hora);

    // A los 15 minutos del final llega el aviso, una sola vez.
    await s.e.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-170 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await avisarPorHorasPorTerminar({ DB: s.e.DB } as unknown as Env, s.e.DB)).toBe(1);
    expect(await avisarPorHorasPorTerminar({ DB: s.e.DB } as unknown as Env, s.e.DB)).toBe(0);

    // Se pasa 12 minutos sin agregar: 5 de cortesía y 7 se cobran por minuto.
    await s.e.DB.prepare(
      "UPDATE viajes SET iniciado_en = datetime('now', '-192 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await c.paso(id, 'terminar')).toBe(200);
    const fin = await s.leer(id);
    expect(fin?.estado).toBe('terminado');
    expect(fin?.extra_minutos).toBe(7);
    expect(fin?.extra_cliente).toBeGreaterThan(0);
    expect(fin?.final).toBe(cot.total + hora + Number(fin?.extra_cliente));
    // Al cerrar cobra en mano solo lo que se sumó después de subir: la hora y el tiempo extra.
    expect((await cobroEnManoDeViaje(s.e.DB, id))?.cobrarEnMano).toBe(
      hora + Number(fin?.extra_cliente),
    );
  });

  it('a un conductor con la app de Driver de antes no le llega (no sabría mostrarlo)', async () => {
    const s = await escenario(await mundo(), { appNueva: false });
    const cot = (await s.cotizar(2)).datos.cotizacion as { id: string };
    const r = await s.e.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      s.cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.viaje.id as string;
    expect((await s.ofertas(false)).ofertas.some((o) => o.operacionId === id)).toBe(false);
  });

  it('terminar antes cobra las horas pedidas', async () => {
    const s = await escenario(await mundo());
    const cot = (await s.cotizar(3)).datos.cotizacion as { id: string; total: number };
    const r = await s.e.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      s.cliente.token,
    );
    const id = r.datos.viaje.id as string;
    expect((await s.ofertas(true)).ofertas.some((o) => o.operacionId === id)).toBe(true);
    const c = s.conductor;
    expect(await c.paso(id, 'aceptar')).toBe(200);
    expect(await c.paso(id, 'llegue')).toBe(200);
    expect(await c.paso(id, 'iniciar', { pin: await s.pin(id), efectivoCobrado: true })).toBe(200);
    expect(await c.paso(id, 'terminar')).toBe(200);
    const fin = await s.leer(id);
    expect(fin?.estado).toBe('terminado');
    expect(fin?.extra_minutos ?? 0).toBe(0);
    expect(fin?.final).toBe(cot.total);
  });
});
