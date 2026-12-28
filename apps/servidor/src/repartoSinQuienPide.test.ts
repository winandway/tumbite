import { afterEach, describe, expect, it, vi } from 'vitest';
import { AJUSTES_AGENTE_DE_FABRICA, candidatosAgente } from './agenteOferta';
import { candidatosParaOperacion, repartirOperaciones } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { olvidarRadioOferta } from './radioOferta';
import { conductoresConectadosCerca, llamarConductoresCerca } from './sinConductoresCerca';

/**
 * C-REPARTO-SIN-QUIEN-PIDE (28 dic 2026, reportado en vivo) — todos los países.
 *
 * Una persona con los dos papeles (cliente y conductor en una sola cuenta) pide un viaje estando
 * conectada como conductora del mismo servicio. El reparto la ponía de primera candidata de su propio
 * viaje (está a 0 km), la base ignoraba esa oferta (nadie se lleva a sí mismo) y la vuelta se perdía en
 * silencio: nadie más recibía el viaje y no quedaba escrito por qué, hasta que su ubicación dejaba de
 * ser fresca, unos tres minutos.
 */
afterEach(() => vi.unstubAllGlobals());

const MIAMI = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: ORIGEN.lat + 5 / 111, lng: ORIGEN.lng, direccion: 'Destino' };
const alNorte = (km: number) => ({ lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng });

async function escenario() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('exp.host')) return new Response('{}', { status: 200 });
    const n = (JSON.parse(String(init?.body)) as unknown[]).length;
    return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok' })) });
  });
  const m = mundo({}, { host: 'staging.tumbite.com' });
  olvidarRadioOferta(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const quienPide = await m.cuenta('cliente', 'Paula Pasajera');
  const abrir = async (servicio: string) => {
    for (const ruta of ['', `/zonas/${MIAMI}`]) {
      const r = await m.llamar(
        'PUT',
        `/datos/admin/servicios/${servicio}${ruta}`,
        { estado: 'disponible' },
        admin.token,
      );
      expect(r.estado, `${servicio}: ${JSON.stringify(r.datos)}`).toBe(200);
    }
  };
  await abrir('moto');
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: MIAMI,
      tarifa: { base: 100, porKm: 50, porMinuto: 5, minimo: 150 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const conductorA = (km: number) => conductorDeMoto(m, alNorte(km), MIAMI);
  /** La MISMA cuenta que pide, con todo en regla como conductora y conectada en la recogida. */
  const tambienConduce = async () => {
    await conductorDeMoto(
      {
        ...m,
        cuenta: (rol: never, nombre: never) =>
          rol === 'repartidor' ? Promise.resolve(quienPide) : m.cuenta(rol, nombre),
      } as never,
      alNorte(0),
      MIAMI,
    );
    // C-CUENTA-UNICA: su papel principal es el de conductora; en la app de Divoox entra como clienta.
    await m.DB.batch([
      m.DB.prepare("UPDATE usuarios SET rol = 'repartidor' WHERE id = ?").bind(quienPide.id),
      m.DB.prepare(
        "INSERT OR REPLACE INTO usuario_papeles (usuario_id, papel, estado) VALUES (?, 'cliente', 'activo')",
      ).bind(quienPide.id),
      m.DB.prepare("UPDATE sesiones SET papel = 'cliente' WHERE usuario_id = ?").bind(quienPide.id),
    ]);
    expect(await elegibles()).toContain(quienPide.id);
  };
  const elegibles = async () =>
    (
      await m.DB.prepare(
        "SELECT conductor_id FROM conductores_elegibles WHERE servicio_id = 'moto' AND zona_id = ?",
      )
        .bind(MIAMI)
        .all<{ conductor_id: string }>()
    ).results.map((r) => r.conductor_id);
  /** Pedir ya mueve el despacho: lo que haya después es la PRIMERA vuelta. */
  const pedir = async () => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      quienPide.token,
    );
    expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      quienPide.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    return v.datos.viaje.id as string;
  };
  const ofertas = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
      )
        .bind(id)
        .all<{ conductor_id: string }>()
    ).results.map((o) => o.conductor_id);
  const motivos = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT datos_json FROM eventos_operacion WHERE operacion_id = ? AND tipo = 'sin_oferta' ORDER BY id",
      )
        .bind(id)
        .all<{ datos_json: string }>()
    ).results.map(
      (e) => JSON.parse(e.datos_json) as { motivo: string; descartes: Record<string, number> },
    );
  /** La base ignora en silencio la oferta a estos conductores (como el disparador de la cuenta única). */
  const ignorar = async (ids: string[]) => {
    await m.DB.prepare(
      `CREATE TRIGGER prueba_ignora_oferta BEFORE INSERT ON ofertas_operacion
         WHEN NEW.conductor_id IN (${ids.map((i) => `'${i}'`).join(', ')})
       BEGIN SELECT RAISE(IGNORE); END`,
    ).run();
  };
  const repartir = () => repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
  return {
    m,
    abrir,
    quienPide,
    conductorA,
    tambienConduce,
    pedir,
    ofertas,
    motivos,
    ignorar,
    repartir,
  };
}

describe('C-REPARTO-SIN-QUIEN-PIDE: quien pide el viaje no es candidato de su propio viaje', () => {
  it('conectada como conductora a 0 km, con otro a 1 km: el otro recibe la oferta en la primera vuelta', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const otro = await e.conductorA(1);
    const id = await e.pedir();
    expect(await e.ofertas(id)).toEqual([otro.id]);
    expect(await e.motivos(id)).toEqual([]);
  });

  it.each(['moto', 'carro', 'envios', 'carga'] as const)(
    'en %s: quien pide no sale entre los candidatos de lo suyo; con otro cliente, sí',
    async (servicio) => {
      const e = await escenario();
      await e.abrir(servicio);
      const yo = await conductorDeMoto(e.m, alNorte(0), MIAMI, servicio);
      const otro = await conductorDeMoto(e.m, alNorte(1), MIAMI, servicio);
      // C-CARGA: Carga solo va a un vehículo de carga.
      if (servicio === 'carga')
        await e.m.DB.prepare("UPDATE vehiculos SET carroceria = 'pickup'").run();
      const candidatos = async (clienteId: string) =>
        (
          await candidatosParaOperacion(undefined, e.m.DB, {
            id: 'viaje-de-prueba',
            servicioId: servicio,
            zonaId: MIAMI,
            lat: ORIGEN.lat,
            lng: ORIGEN.lng,
            clienteId,
          })
        ).candidatos.map((c) => c.conductorId);
      expect(await candidatos(e.quienPide.id)).toEqual([yo.id, otro.id]);
      expect(await candidatos(yo.id)).toEqual([otro.id]);
    },
  );

  it('la segunda oferta tampoco se pierde en ella: vence la del primero y la vuelta siguiente va al otro', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const primero = await e.conductorA(1);
    const segundo = await e.conductorA(2);
    const id = await e.pedir();
    expect(await e.ofertas(id)).toEqual([primero.id]);
    await e.m.DB.prepare(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-1 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    await e.repartir();
    expect(await e.ofertas(id)).toEqual([segundo.id]);
    expect(await e.motivos(id)).toEqual([]);
  });

  it('C-REPARTO-SIN-ESPERAS: al cotizar, ella no cuenta como el conductor que hay cerca', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const cotizar = async (token: string) => {
      const r = await e.m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
        token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      return (r.datos.cotizacion.conductoresCerca ?? r.datos.conductoresCerca) as { hay: boolean };
    };
    expect((await cotizar(e.quienPide.token)).hay).toBe(false);
    const otra = await e.m.cuenta('cliente', 'Otra Pasajera');
    expect((await cotizar(otra.token)).hay).toBe(true);
  });

  it('si es la única conectada, queda escrito que no hay nadie', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const id = await e.pedir();
    expect(await e.ofertas(id)).toEqual([]);
    expect((await e.motivos(id)).map((x) => x.motivo)).toEqual(['nadie_en_el_radio']);
  });

  it('su propio sondeo de conductora no mueve su viaje, y ella sí recibe los de otros', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const { viajePorMoverSql } = await import('./rutas/viajes');
    const id = await e.pedir();
    const porMover = async () =>
      (
        await e.m.DB.prepare(viajePorMoverSql('?1', 'o.id'))
          .bind(e.quienPide.id)
          .all<{ id: string }>()
      ).results.map((r) => r.id);
    expect(await porMover()).toEqual([]);
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    await e.m.DB.prepare('UPDATE operaciones SET cliente_id = ? WHERE id = ?')
      .bind(otro.id, id)
      .run();
    expect(await porMover()).toEqual([id]);
    await e.repartir();
    expect(await e.ofertas(id)).toEqual([e.quienPide.id]);
  });

  it('puesta como su propio conductor preferido, el viaje pasa a los demás en la misma vuelta', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const id = await e.pedir();
    await e.m.DB.prepare('UPDATE viajes SET conductor_preferido_id = ? WHERE operacion_id = ?')
      .bind(e.quienPide.id, id)
      .run();
    // Guardado para su hora: con otro preferido, el reparto lo esperaría sin pasar a nadie.
    await e.m.DB.prepare(
      "UPDATE viajes SET programado_para = datetime('now', '+2 hours') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    const otro = await e.conductorA(1);
    await e.repartir();
    expect(await e.ofertas(id)).toEqual([otro.id]);
  });
});

describe('C-REPARTO-SIN-QUIEN-PIDE: una oferta que la base no guarda no gasta la vuelta', () => {
  it('pasa al siguiente en la misma vuelta', async () => {
    const e = await escenario();
    const primero = await e.conductorA(0.5);
    const segundo = await e.conductorA(1);
    await e.ignorar([primero.id]);
    const id = await e.pedir();
    expect(await e.ofertas(id)).toEqual([segundo.id]);
  });

  it('si no se le pudo crear a ninguno, el motivo queda escrito', async () => {
    const e = await escenario();
    const a = await e.conductorA(0.5);
    const b = await e.conductorA(1);
    await e.ignorar([a.id, b.id]);
    const id = await e.pedir();
    expect(await e.ofertas(id)).toEqual([]);
    const [motivo, ...mas] = await e.motivos(id);
    expect(mas).toEqual([]);
    expect(motivo).toMatchObject({
      motivo: 'oferta_no_creada',
      descartes: { oferta_no_creada: 2 },
    });
  });

  it('si otra vuelta ya lo ofreció mientras esta elegía, no lo ofrece a un segundo conductor', async () => {
    const e = await escenario();
    const id = await e.pedir(); // sin nadie: sigue buscando
    await e.conductorA(0.5);
    const deLaOtra = await e.conductorA(1);
    // La otra vuelta gana justo antes de que esta cree su oferta, y a OTRO conductor.
    let gano = false;
    const db = new Proxy(e.m.DB, {
      get(real, clave) {
        const v = Reflect.get(real, clave) as unknown;
        if (clave !== 'prepare') return typeof v === 'function' ? v.bind(real) : v;
        return (sql: string) => {
          const s = real.prepare(sql);
          if (gano || !sql.includes('INSERT INTO ofertas_operacion')) return s;
          return {
            bind: (...valores: unknown[]) => ({
              all: async () => {
                gano = true;
                await real
                  .prepare(
                    `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
                     SELECT ?1, usuario_id, vehiculo_activo_id, 'ofrecida', datetime('now', '+1 minute')
                       FROM repartidores WHERE usuario_id = ?2`,
                  )
                  .bind(id, deLaOtra.id)
                  .run();
                return s.bind(...valores).all();
              },
            }),
          };
        };
      },
    });
    await repartirOperaciones({ DB: db, ...e.m.extra } as never, db);
    expect(gano).toBe(true);
    expect(await e.ofertas(id)).toEqual([deLaOtra.id]);
    // No es un motivo que anotar: el viaje sí está ofrecido (solo queda el de cuando no había nadie).
    expect((await e.motivos(id)).map((x) => x.motivo)).toEqual(['nadie_en_el_radio']);
  });
});

describe('C-REPARTO-SIN-QUIEN-PIDE: a quien pide tampoco se le llama a conectarse', () => {
  it('desconectada, ni el llamado del reparto ni el agente de oferta la avisan de su propio viaje', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const otro = await e.conductorA(1);
    const apagar = (id: string) =>
      e.m.DB.batch([
        e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(id),
        e.m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?').bind(
          `persona-${id.slice(0, 8)}@correo-real.net`,
          id,
        ),
      ]);
    await apagar(e.quienPide.id);
    await apagar(otro.id);
    const viaje = {
      servicioId: 'moto',
      zonaId: MIAMI,
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pais: 'US',
      moneda: 'USD',
      comision: 0,
    };
    const agente = (cliente: string | null) =>
      candidatosAgente(
        e.m.DB,
        { ...AJUSTES_AGENTE_DE_FABRICA, silencioDesde: 0, silencioHasta: 0 },
        {
          id: 'viaje-de-prueba',
          cliente_id: cliente,
          servicio_id: 'moto',
          zona_id: MIAMI,
          zona: 'Miami',
          zona_horaria: 'America/New_York',
          pais: 'US',
          moneda: 'USD',
          origen_lat: ORIGEN.lat,
          origen_lng: ORIGEN.lng,
          total: 500,
          tarifa_servicio: 0,
          puntos_monto: 0,
          segundos: 60,
          ofertas: 0,
          viva: 0,
          avisados: 0,
          ultimo_aviso: null,
        },
        new Date(),
      );
    // Con un viaje de otra persona, a ella sí se la puede avisar (la prueba no pasa por casualidad).
    expect((await agente(null)).map((c) => c.id)).toContain(e.quienPide.id);
    expect((await agente(e.quienPide.id)).map((c) => c.id)).toEqual([otro.id]);

    const id = await e.pedir();
    const llamados = (
      await e.m.DB.prepare(
        'SELECT conductor_id FROM llamados_cliente_cerca WHERE operacion_id = ? ORDER BY km',
      )
        .bind(id)
        .all<{ conductor_id: string }>()
    ).results.map((x) => x.conductor_id);
    expect(llamados).toEqual([otro.id]);
    expect(
      await llamarConductoresCerca(undefined, e.m.DB, {
        id,
        clienteId: e.quienPide.id,
        ...viaje,
      }),
    ).toBe(0);
  });

  it('conectada, no cuenta como cobertura de su propio viaje', async () => {
    const e = await escenario();
    await e.tambienConduce();
    const p = { servicioId: 'moto', zonaId: MIAMI, lat: ORIGEN.lat, lng: ORIGEN.lng };
    expect(await conductoresConectadosCerca(e.m.DB, p)).toEqual([e.quienPide.id]);
    expect(await conductoresConectadosCerca(e.m.DB, { ...p, clienteId: e.quienPide.id })).toEqual(
      [],
    );
  });
});
