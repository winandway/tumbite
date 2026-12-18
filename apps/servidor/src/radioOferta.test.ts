import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RADIO_OFERTA_DE_FABRICA,
  RADIO_OFERTA_FABRICA,
  esquemaRadioOferta,
  radioDeLaOferta,
} from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { repartirOperaciones } from './operaciones';
import { llamarConductoresCerca } from './sinConductoresCerca';
import { olvidarRadioOferta } from './radioOferta';

/**
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países, todos los servicios de
 * viaje y envío. Un viaje corto y barato no se le ofrece a un conductor lejos.
 *
 * Casos reales del 17 dic (producción, solo lectura): un viaje de Moto en Valencia que le dejaba 1,58
 * al conductor se ofreció en cadena a doce conductores, los últimos a 7,7, 8,6, 11,3 y 13,6 km; nadie lo
 * tomó y quedó «sin conductor». En Guayana, un viaje de Unare al centro de Puerto Ordaz de dos o tres
 * dólares les llegaba a conductores en San Félix. El radio era fijo: 15 km para todo.
 *
 * Comprobado en ROJO: con el radio fijo de 15 km, el viaje corto se le ofrece al conductor a 7,7 km, la
 * cotización dice que hay conductores cerca con uno a 8 km, y Camila llama a un desconectado a 9 km
 * (sin ningún tope de distancia).
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
/** Unos 2 km al norte: un viaje corto y barato. */
const CORTO = { lat: ORIGEN.lat + 2 / 111, lng: ORIGEN.lng, direccion: 'Cerca' };
/** Unos 12 km al norte: un viaje largo. */
const LARGO = { lat: ORIGEN.lat + 12 / 111, lng: ORIGEN.lng, direccion: 'Lejos' };

function sinRed() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok' })) });
    }
    return new Response('{}', { status: 200 });
  });
}

type Servicio = 'moto' | 'carro';

async function escenario(servicio: Servicio = 'moto') {
  sinRed();
  const m = mundo({}, { host: 'staging.tumbite.com' });
  olvidarRadioOferta(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}/zonas/US-FL-MIAMI`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio,
      zona: 'US-FL-MIAMI',
      tarifa: { base: 100, porKm: 50, porMinuto: 5, minimo: 150 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  /** Un conductor conectado, con ubicación fresca, a `km` al norte de la recogida. */
  const conductorA = (km: number) =>
    conductorDeMoto(m, { lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng }, 'US-FL-MIAMI', servicio);
  const cotizar = (destino = CORTO) =>
    m.llamar('POST', '/datos/viajes/cotizar', { servicio, origen: ORIGEN, destino }, cliente.token);
  const pedir = async (destino = CORTO) => {
    const cot = await cotizar(destino);
    expect(cot.estado).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(v.estado).toBe(201);
    return v.datos.viaje.id as string;
  };
  const ofertas = async (id: string) =>
    (
      await m.DB.prepare(
        'SELECT conductor_id, km FROM ofertas_operacion WHERE operacion_id = ? ORDER BY creada_en',
      )
        .bind(id)
        .all<{ conductor_id: string; km: number }>()
    ).results;
  /** Pasa el tiempo: el viaje lleva `min` minutos buscando. */
  const buscandoHace = async (id: string, min: number) => {
    await m.DB.prepare('UPDATE operaciones SET creado_en = datetime(creado_en, ?) WHERE id = ?')
      .bind(`-${min} minutes`, id)
      .run();
    await m.DB.prepare(
      "UPDATE eventos_operacion SET creado_en = datetime(creado_en, ?) WHERE operacion_id = ? AND estado_nuevo = 'buscando'",
    )
      .bind(`-${min} minutes`, id)
      .run();
  };
  /** Lo mismo, en segundos: el pasajero no espera minutos (C-RADIO-RAPIDO). */
  const buscandoHaceSeg = async (id: string, seg: number) => {
    await m.DB.prepare('UPDATE operaciones SET creado_en = datetime(creado_en, ?) WHERE id = ?')
      .bind(`-${seg} seconds`, id)
      .run();
    await m.DB.prepare(
      "UPDATE eventos_operacion SET creado_en = datetime(creado_en, ?) WHERE operacion_id = ? AND estado_nuevo = 'buscando'",
    )
      .bind(`-${seg} seconds`, id)
      .run();
  };
  const repartir = () => repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
  return {
    m,
    admin,
    cliente,
    conductorA,
    cotizar,
    pedir,
    ofertas,
    buscandoHace,
    buscandoHaceSeg,
    repartir,
  };
}

describe('C-RADIO-OFERTA-PRECIO · la regla (una sola pieza)', () => {
  it('el tope sale del largo del viaje, con su piso y su techo por servicio', () => {
    const cfg = RADIO_OFERTA_FABRICA;
    // Valencia: Moto corta (unos 2 km) → al empezar y en los 2 primeros minutos, nunca más allá de 3 km.
    expect(
      radioDeLaOferta(cfg, { servicio: 'moto', pais: 'VE', kmViaje: 2, minutosBuscando: 2 }),
    ).toEqual({ radioKm: 3, topeKm: 3 });
    // C-DESPACHO-POR-RONDAS: si nadie lo toma, se amplía por minuto, pero nunca más allá del techo de Moto (7 km).
    expect(
      radioDeLaOferta(cfg, { servicio: 'moto', pais: 'VE', kmViaje: 2, minutosBuscando: 9 }),
    ).toEqual({ radioKm: 7, topeKm: 7 });
    // Guayana: Unare → centro de Puerto Ordaz en Carro, unos 6 km → hasta 6 km al empezar, no San Félix.
    expect(
      radioDeLaOferta(cfg, { servicio: 'carro', pais: 'VE', kmViaje: 6, minutosBuscando: 2 }),
    ).toEqual({ radioKm: 6, topeKm: 6 });
    // Un viaje largo: el radio crece por minuto hasta el techo del servicio.
    const largo = { servicio: 'moto', pais: 'VE', kmViaje: 20 };
    expect(radioDeLaOferta(cfg, { ...largo, minutosBuscando: 0 }).radioKm).toBe(3);
    // C-RADIO-RAPIDO: el radio llega a su tope en menos de un minuto (el pasajero se va a los 30 o 50 s).
    expect(radioDeLaOferta(cfg, { ...largo, minutosBuscando: 0.5 }).radioKm).toBe(6);
    expect(radioDeLaOferta(cfg, { ...largo, minutosBuscando: 2 }).radioKm).toBe(7);
    expect(radioDeLaOferta(cfg, { ...largo, minutosBuscando: 60 })).toEqual({
      radioKm: 7,
      topeKm: 7,
    });
    // Sin destino no hay largo ni precio: el techo.
    expect(
      radioDeLaOferta(cfg, { servicio: 'carro', pais: 'US', kmViaje: null, minutosBuscando: 99 })
        .topeKm,
    ).toBe(RADIO_OFERTA_DE_FABRICA.carro.techoKm);
    // Ningún servicio de fábrica llega a los 15 km de antes, salvo Carga.
    for (const [s, r] of Object.entries(RADIO_OFERTA_DE_FABRICA))
      expect(r.techoKm, s).toBeLessThanOrEqual(s === 'carga' ? 15 : 10);
  });

  it('C-RADIO-RAPIDO: de fábrica, ningún servicio tarda más de un minuto en llegar a su tope', () => {
    // Valencia, día del lanzamiento (18 dic 2026): con 1 km por minuto, la primera oferta de Carro llegó a los
    // 4, 6 y 7 minutos y 4 viajes de Moto se cancelaron a los 12-50 s sin ninguna oferta.
    for (const [s, r] of Object.entries(RADIO_OFERTA_DE_FABRICA))
      expect((r.techoKm - r.inicialKm) / r.porMinutoKm, s).toBeLessThanOrEqual(1);
    const largo = { pais: 'VE', kmViaje: 20 };
    expect(
      radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...largo, servicio: 'moto', minutosBuscando: 0.5 })
        .radioKm,
    ).toBe(6);
    expect(
      radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...largo, servicio: 'carro', minutosBuscando: 1 })
        .radioKm,
    ).toBe(10);
  });

  it('manda el ajuste del país, luego el del servicio, luego fábrica; el panel valida', () => {
    const cfg = esquemaRadioOferta.parse({
      ajustes: [
        {
          servicio: 'moto',
          pais: null,
          inicialKm: 2,
          porMinutoKm: 0.5,
          kmPorKmViaje: 1.5,
          techoKm: 6,
        },
        { servicio: 'moto', pais: 've', inicialKm: 4, porMinutoKm: 1, kmPorKmViaje: 1, techoKm: 9 },
      ],
    });
    const v = { servicio: 'moto', kmViaje: 2, minutosBuscando: 0 };
    expect(radioDeLaOferta(cfg, { ...v, pais: 'VE' }).topeKm).toBe(4);
    expect(radioDeLaOferta(cfg, { ...v, pais: 'US' }).topeKm).toBe(3);
    expect(radioDeLaOferta(cfg, { ...v, servicio: 'carro', pais: 'VE' }).topeKm).toBe(4);
    // Inicial mayor que el techo, o el mismo servicio y país dos veces: no se guarda.
    const malo = {
      servicio: 'moto',
      pais: null,
      inicialKm: 9,
      porMinutoKm: 1,
      kmPorKmViaje: 1,
      techoKm: 5,
    };
    expect(esquemaRadioOferta.safeParse({ ajustes: [malo] }).success).toBe(false);
    const bueno = { ...malo, inicialKm: 3 };
    expect(esquemaRadioOferta.safeParse({ ajustes: [bueno, bueno] }).success).toBe(false);
  });
});

describe('C-RADIO-OFERTA-PRECIO · el despacho', () => {
  it('caso Valencia: un viaje corto NO se le ofrece a conductores a 7,7 ni a 13,6 km', async () => {
    const { conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('moto');
    await conductorA(7.7);
    await conductorA(13.6);
    const id = await pedir(CORTO);
    expect(await ofertas(id)).toEqual([]);
    // Ni aunque lleve nueve minutos buscando: 7,7 y 13,6 km pasan del techo de Moto (7 km).
    await buscandoHace(id, 9);
    await repartir();
    expect(await ofertas(id)).toEqual([]);
  });

  it('con uno cerca, el viaje corto va a él (y nunca al lejano)', async () => {
    const { conductorA, pedir, ofertas } = await escenario('moto');
    await conductorA(7.7);
    const cerca = await conductorA(1.5);
    const id = await pedir(CORTO);
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([cerca.id]);
  });

  it('un viaje largo empieza cerca y el radio crece por minuto hasta su tope', async () => {
    const { conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('moto');
    const aSeis = await conductorA(6);
    const id = await pedir(LARGO);
    // Primera ronda: 3 km. A 6 km, todavía no.
    expect(await ofertas(id)).toEqual([]);
    // A los 4 minutos el radio ya es 7 km (el techo de Moto): ahora sí.
    await buscandoHace(id, 4);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([aSeis.id]);
  });

  it('C-RADIO-RAPIDO: Moto de 6,5 km con el conductor a 5 km — la oferta sale a los 30 segundos, no a los 2 minutos', async () => {
    const { conductorA, pedir, ofertas, buscandoHaceSeg, repartir } = await escenario('moto');
    const aCinco = await conductorA(5);
    const id = await pedir({ lat: ORIGEN.lat + 6.5 / 111, lng: ORIGEN.lng, direccion: 'Lejos' });
    expect(await ofertas(id)).toEqual([]);
    await buscandoHaceSeg(id, 30);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([aCinco.id]);
  });

  it('C-RADIO-RAPIDO: Carro de 7 km con el conductor a 6,5 km — la oferta sale a los 30 segundos (antes, a los 3 minutos)', async () => {
    const { conductorA, pedir, ofertas, buscandoHaceSeg, repartir } = await escenario('carro');
    const aSeis = await conductorA(6.5);
    const id = await pedir({ lat: ORIGEN.lat + 7 / 111, lng: ORIGEN.lng, direccion: 'Lejos' });
    expect(await ofertas(id)).toEqual([]);
    await buscandoHaceSeg(id, 30);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([aSeis.id]);
  });

  it('el ajuste del panel vale en la siguiente oferta, sin publicar nada', async () => {
    const { m, admin, conductorA, pedir, ofertas, repartir } = await escenario('moto');
    const lejos = await conductorA(7.7);
    const id = await pedir(CORTO);
    expect(await ofertas(id)).toEqual([]);
    const r = await m.llamar(
      'PUT',
      '/datos/admin/oferta-radio',
      {
        ajustes: [
          {
            servicio: 'moto',
            pais: 'US',
            inicialKm: 9,
            porMinutoKm: 1,
            kmPorKmViaje: 1,
            techoKm: 12,
          },
        ],
      },
      admin.token,
    );
    expect(r.estado).toBe(200);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([lejos.id]);
  });
});

describe('C-RADIO-OFERTA-PRECIO · la cotización y el llamado de Camila usan el mismo tope', () => {
  it('antes de pedir: con el único conductor a 8 km, un viaje corto dice que no hay nadie cerca', async () => {
    const { conductorA, cotizar } = await escenario('moto');
    await conductorA(8);
    expect((await cotizar(CORTO)).datos.cotizacion.conductoresCerca.hay).toBe(false);
    await conductorA(2.5);
    expect((await cotizar(CORTO)).datos.cotizacion.conductoresCerca.hay).toBe(true);
  });

  it('Camila no llama a un desconectado que está más lejos que el tope del viaje', async () => {
    const { m } = await escenario('carro');
    const desconectado = async (km: number) => {
      const c = await conductorDeMoto(
        m,
        { lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng },
        'US-FL-MIAMI',
        'carro',
      );
      await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
        .bind(c.id)
        .run();
      await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
        .bind(`conductor-${c.id.slice(0, 8)}@correo-real.net`, c.id)
        .run();
      return c;
    };
    const lejos = await desconectado(9);
    const cerca = await desconectado(3);
    const base = {
      servicioId: 'carro',
      zonaId: 'US-FL-MIAMI',
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pais: 'US',
      moneda: 'USD',
      comision: 0,
    };
    await llamarConductoresCerca(undefined, m.DB, { ...base, id: 'op-corto', kmTope: 4 });
    const llamados = (
      await m.DB.prepare('SELECT conductor_id FROM llamados_cliente_cerca WHERE operacion_id = ?')
        .bind('op-corto')
        .all<{ conductor_id: string }>()
    ).results.map((r) => r.conductor_id);
    expect(llamados).toEqual([cerca.id]);
    expect(llamados).not.toContain(lejos.id);
  });
});

describe('C-RADIO-OFERTA-PRECIO · Configuración del superadmin', () => {
  it('lee lo de fábrica, guarda con auditoría y rechaza lo que no cuadra', async () => {
    const { m, admin, cliente } = await escenario('moto');
    const g = await m.llamar('GET', '/datos/admin/oferta-radio', undefined, admin.token);
    expect(g.estado).toBe(200);
    expect(g.datos.ajustes).toEqual([]);
    expect(g.datos.deFabrica.moto).toEqual(RADIO_OFERTA_DE_FABRICA.moto);
    expect(
      (await m.llamar('GET', '/datos/admin/oferta-radio', undefined, cliente.token)).estado,
    ).toBe(403);
    const malo = await m.llamar(
      'PUT',
      '/datos/admin/oferta-radio',
      {
        ajustes: [
          {
            servicio: 'moto',
            pais: null,
            inicialKm: 9,
            porMinutoKm: 1,
            kmPorKmViaje: 1,
            techoKm: 5,
          },
        ],
      },
      admin.token,
    );
    expect(malo.estado).toBe(400);
    const nuevo = {
      ajustes: [
        {
          servicio: 'carro',
          pais: 'VE',
          inicialKm: 3,
          porMinutoKm: 1,
          kmPorKmViaje: 1,
          techoKm: 8,
        },
      ],
    };
    expect((await m.llamar('PUT', '/datos/admin/oferta-radio', nuevo, admin.token)).estado).toBe(
      200,
    );
    const despues = await m.llamar('GET', '/datos/admin/oferta-radio', undefined, admin.token);
    expect(despues.datos.ajustes).toEqual(nuevo.ajustes);
    const audit = await m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json FROM auditoria_admin WHERE accion = 'oferta_radio.cambiar'",
    ).first<{ actor_id: string; antes_json: string; despues_json: string }>();
    expect(audit?.actor_id).toBe(admin.id);
    expect(JSON.parse(audit!.antes_json)).toEqual({ ajustes: [] });
    expect(JSON.parse(audit!.despues_json)).toEqual(nuevo);
  });
});
