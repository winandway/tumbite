import { describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG, type DesgloseViaje, horaLocal } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { sembrarTabuladorVigia } from './semillaTabuladorVigia';
import { TABULADOR_EL_VIGIA } from './tabuladorElVigia';

/**
 * C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, Richard) — Venezuela, El Vigía, Moto.
 *
 * El caso: Moto de «Avenida 15, El Vigía» a «Caño Seco II, La Blanca» (4,9 km). A las 00:48 Divoox
 * cobró 1,30 $: la regreso «Centro → casco urbano» (1 $, con el círculo de 4 km del casco) tapaba a
 * La Blanca y ganaba la ruta más barata, más el 30 % de la noche. La competencia cobraba 5,25 $.
 * La orden: «En el día $3 y después de las 12 de la noche 5,25, ponla en 5», ajustable en tiempo real.
 *
 * Por la API, como el panel y las apps: el equipo enciende en «Cómo cobra la ciudad» la hoja tal cual y
 * las carreras cortas como la ciudad, y le pone a la ruta su precio de madrugada. Sin publicar código.
 */
const AV_15 = { lat: 8.6188899, lng: -71.6491279, direccion: 'Avenida 15, El Vigía, Mérida' };
const CANO_SECO_II = {
  lat: 8.6350337,
  lng: -71.6186862,
  direccion: 'Caño Seco II, La Blanca 5145, Mérida, Venezuela',
};
const lugar = (nombre: string) => {
  const d = TABULADOR_EL_VIGIA.find((x) => x.nombre === nombre);
  if (!d) throw new Error(nombre);
  return { lat: d.lat, lng: d.lng, direccion: nombre };
};

/** La próxima vez (a más de una hora) que en El Vigía sea esa hora en punto, más 10 minutos. */
function proxima(hora: number): string {
  let t = Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 3_600_000;
  while (horaLocal(new Date(t), EVG.zonaHoraria) !== hora) t += 3_600_000;
  return new Date(t + 10 * 60_000).toISOString();
}

type Cotizacion = {
  id: string;
  total: number;
  precioZona: boolean;
  lugarZona?: string;
  recargoNoche: { pb: number; monto: number; madrugada?: boolean } | null;
  desglose: DesgloseViaje;
};

type RutaPanel = {
  id: string;
  zona: string;
  servicio: string;
  desde: { lat: number; lng: number; radioKm: number; nombre: string } | null;
  hasta: { lat: number; lng: number; radioKm: number; nombre: string };
  precio: number;
  precioIdaVuelta: number | null;
  precioNoche: number | null;
  precioMadrugada: number | null;
  grupo: string | null;
  reparto?: {
    pasajero: number;
    noche: { pasajero: number } | null;
    madrugada?: { pasajero: number } | null;
  };
};

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero El Vigía');
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía para Moto',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  expect(await sembrarTabuladorVigia(m.DB)).not.toBeNull();
  const cotizar = async (
    origen: { lat: number; lng: number; direccion: string },
    destino: { lat: number; lng: number; direccion: string },
    extra = {},
  ) => {
    const c = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen, destino, tarifaServicio: true, ...extra },
      cliente.token,
    );
    expect(c.estado, JSON.stringify(c.datos)).toBe(201);
    return c.datos.cotizacion as Cotizacion;
  };
  const cobro = (cuerpo: Record<string, unknown>) =>
    m.llamar(
      'PUT',
      '/datos/admin/viajes/cobro-ciudad',
      { zona: EVG.id, servicio: 'moto', ...cuerpo },
      admin.token,
    );
  const rutas = async () => {
    const l = await m.llamar(
      'GET',
      `/datos/admin/viajes/precios-zona?zona=${EVG.id}&servicio=moto`,
      undefined,
      admin.token,
    );
    expect(l.estado).toBe(200);
    return l.datos.rutas as RutaPanel[];
  };
  /** Cambiar la ruta de ida desde el casco urbano a `nombre`, como el formulario del panel. */
  const editarIda = async (nombre: string, cambio: Record<string, unknown>) => {
    const ida = (await rutas()).find(
      (x) => x.hasta.nombre === nombre && x.desde?.nombre === 'El Vigía (casco urbano)',
    );
    if (!ida) throw new Error(nombre);
    return m.llamar(
      'PUT',
      `/datos/admin/viajes/precios-zona/${ida.id}`,
      {
        zona: ida.zona,
        servicio: ida.servicio,
        desde: ida.desde,
        hasta: ida.hasta,
        precio: ida.precio,
        precioIdaVuelta: ida.precioIdaVuelta,
        grupo: ida.grupo,
        ...cambio,
      },
      admin.token,
    );
  };
  /** Lo que ordenó Richard, por el panel: la hoja tal cual, carreras cortas = la ciudad, 5 $ de madrugada. */
  const aplicarOrden = async () => {
    const c = await cobro({ exacto: true, grupoNucleo: 'Carreras cortas' });
    expect(c.estado, JSON.stringify(c.datos)).toBe(200);
    for (const nombre of ['Alta Vista', 'Blanca Universidad']) {
      const r = await editarIda(nombre, { precioMadrugada: 500 });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect((r.datos.ruta as RutaPanel).precioMadrugada).toBe(500);
    }
  };
  return { m, admin, cliente, cotizar, cobro, rutas, editarIda, aplicarOrden };
}

describe('C-TABULADOR-NUCLEO: Avenida 15 → Caño Seco II (La Blanca) en Moto', () => {
  it('de día cobra los 3 $ de la hoja de La Blanca, nunca la carrera corta de 1 $', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    const c = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(14) });
    expect(c.precioZona).toBe(true);
    expect(['Alta Vista', 'Blanca Universidad']).toContain(c.lugarZona);
    expect(c.total).toBe(300);
    expect(c.recargoNoche).toBeNull();
    // De vuelta, lo mismo.
    const vuelta = await e.cotizar(CANO_SECO_II, AV_15, { programadoPara: proxima(14) });
    expect(vuelta.total).toBe(300);
  });

  it('después de las 12 de la noche cobra 5 $ (el precio de madrugada de la ruta)', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    for (const h of [0, 1, 4]) {
      const c = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(h) });
      expect(c.total, `a las ${h}`).toBe(500);
      expect(c.recargoNoche).toEqual({ pb: 6667, monto: 200, madrugada: true });
      expect(c.desglose.franjaPrecio).toBe('madrugada');
    }
    // A las 5 termina la madrugada (sigue la noche de la ciudad, +30 %); a las 22, la noche.
    expect((await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(5) })).total).toBe(390);
    expect((await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(22) })).total).toBe(390);
    expect((await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(6) })).total).toBe(300);
  });

  it('las carreras cortas siguen a 1 $ y dentro de La Blanca no se cobra el fijo de La Blanca', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    const corta = await e.cotizar(AV_15, lugar('La Páez'), { programadoPara: proxima(14) });
    expect(corta.lugarZona).toBe('La Páez');
    expect(corta.total).toBe(100);
    // Alta Vista → Blanca Universidad (medio kilómetro): por kilómetro, nunca 3 $.
    const dentro = await e.cotizar(lugar('Alta Vista'), lugar('Blanca Universidad'), {
      programadoPara: proxima(14),
    });
    expect(dentro.precioZona).toBe(false);
    expect(dentro.total).toBeLessThan(300);
    // Una calle de La Blanca sin lugar en la hoja (dentro del círculo de 4 km del casco) → Las Delicias
    // (a 0,8 km): por kilómetro. Ni la carrera corta ni el fijo de La Blanca.
    const calle = { lat: 8.6254, lng: -71.6165, direccion: 'Calle de La Blanca' };
    const cerca = await e.cotizar(calle, lugar('Las Delicias'), { programadoPara: proxima(14) });
    expect(cerca.precioZona).toBe(false);
    // Y de esa calle al Centro tampoco es carrera corta (son 3,8 km): por kilómetro.
    const alCentro = await e.cotizar(calle, AV_15, { programadoPara: proxima(14) });
    expect(alCentro.desglose.precioZona).toBeUndefined();
    expect(alCentro.total).toBeGreaterThan(100);
    // Un destino lejano de la hoja sigue con su precio (Palmita, 7 $).
    expect((await e.cotizar(AV_15, lugar('Palmita'), { programadoPara: proxima(14) })).total).toBe(
      700,
    );
  });

  it('sin encender la hoja tal cual, el viaje no pasa por el precio de 1 $ de la carrera corta: así estaba el fallo', async () => {
    const e = await escenario();
    // Lo que había en producción el 17 dic: la ruta más barata que contiene las dos puntas.
    const antes = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(14) });
    expect(antes.desglose.precioZona).toBe(100);
    // Encendido desde el panel, el mismo viaje cobra La Blanca.
    await e.aplicarOrden();
    const despues = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(14) });
    expect(despues.total).toBe(300);
    // Y se vuelve atrás con un toque, en vivo.
    expect((await e.cobro({ exacto: false, grupoNucleo: null })).estado).toBe(200);
    expect(
      (await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(14) })).desglose.precioZona,
    ).toBe(100);
  });
});

describe('C-TARIFA-MADRUGADA: la madrugada se ajusta en vivo desde el panel', () => {
  it('el recargo de madrugada de la ciudad vale para las rutas sin precio propio; quitarlo vuelve a la noche', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    const r = await e.cobro({ madrugada: { recargoPb: 5000, desdeH: 0, hastaH: 5 } });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.cobro.madrugada).toEqual({ recargoPb: 5000, desdeH: 0, hastaH: 5 });
    // KM 9 (3 $) no tiene precio de madrugada: 3 + 50 % = 4,50.
    const km9 = await e.cotizar(AV_15, lugar('KM 9'), { programadoPara: proxima(1) });
    expect(km9.total).toBe(450);
    expect(km9.recargoNoche).toEqual({ pb: 5000, monto: 150, madrugada: true });
    // La ruta con su precio de madrugada manda sobre el recargo de la ciudad.
    expect((await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(1) })).total).toBe(500);
    // Quitar la madrugada: a la 1 vuelve la noche de siempre (+30 %).
    expect((await e.cobro({ madrugada: null })).estado).toBe(200);
    expect((await e.cotizar(AV_15, lugar('KM 9'), { programadoPara: proxima(1) })).total).toBe(390);
  });

  it('el panel muestra y cambia el precio de noche y el de madrugada de cada ruta; nunca por debajo del de día', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    const alta = (await e.rutas()).find(
      (x) => x.hasta.nombre === 'Alta Vista' && x.desde?.nombre === 'El Vigía (casco urbano)',
    );
    expect(alta?.precioMadrugada).toBe(500);
    expect(alta?.reparto?.pasajero).toBe(300);
    expect(alta?.reparto?.noche?.pasajero).toBe(390);
    expect(alta?.reparto?.madrugada?.pasajero).toBe(500);
    const baja = await e.editarIda('Alta Vista', { precioMadrugada: 200 });
    expect(baja.estado).toBe(422);
    expect(baja.datos.campo).toBe('precioMadrugada');
    // Quitarlo (null) vuelve al recargo: a la 1, 3,90 (si Blanca Universidad tampoco lo tiene).
    expect((await e.editarIda('Alta Vista', { precioMadrugada: null })).estado).toBe(200);
    expect((await e.editarIda('Blanca Universidad', { precioMadrugada: null })).estado).toBe(200);
    expect((await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(1) })).total).toBe(390);
  });

  it('una reserva cotizada a las 22 (noche) y pedida para la 1 (madrugada) vuelve a cotizar (409)', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    const cot = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(22) });
    expect(cot.total).toBe(390);
    const bien = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', programadoPara: proxima(23) },
      e.cliente.token,
    );
    // A las 23 sigue siendo noche: el precio vale.
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(201);
    const otra = await e.cotizar(AV_15, CANO_SECO_II, { programadoPara: proxima(22) });
    const mal = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: otra.id, metodoPago: 'efectivo', programadoPara: proxima(1) },
      e.cliente.token,
    );
    expect(mal.estado).toBe(409);
    expect(mal.datos.campo).toBe('cotizacionId');
  });

  it('las horas fuera de rango o iguales se dicen en palabras y no se guarda nada', async () => {
    const e = await escenario();
    const igual = await e.cobro({ madrugada: { recargoPb: 5000, desdeH: 3, hastaH: 3 } });
    expect(igual.estado).toBe(422);
    const grupo = await e.cobro({ grupoNucleo: 'No existe' });
    expect(grupo.estado).toBe(422);
    const l = await e.m.llamar(
      'GET',
      `/datos/admin/viajes/cobro-ciudad?zona=${EVG.id}&servicio=moto`,
      undefined,
      e.admin.token,
    );
    expect(l.datos.cobro).toMatchObject({ exacto: false, grupoNucleo: null, madrugada: null });
    expect(l.datos.cobro.grupos).toContain('Carreras cortas');
  });
});
