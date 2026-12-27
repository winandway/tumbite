import { afterEach, describe, expect, it, vi } from 'vitest';
import { leerParejas } from './ciudadesVecinas';
import type { Env } from './env';
import { hayConductorQueRecibe, repartirOperaciones } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { olvidarRadioOferta } from './radioOferta';
import { conductorDeConfianzaParaPedir } from './rutas/viajesFijos';
import { disponibilidadCerca, hayConductorCerca } from './sinConductoresCerca';
import { demandaYOferta } from './viajesDinamica';

/**
 * C-CIUDADES-VECINAS (27 dic 2026, Richard por Gerencia) — todos los países, apagado de fábrica. Dos
 * ciudades vecinas abiertas comparten el reparto de Moto y Carro en los dos sentidos: el viaje le llega a
 * quien está cerca, sea de la ciudad que sea. Cada conductor conserva su ciudad; no cambian el radio, el
 * orden por cercanía, el precio ni la comisión.
 */
afterEach(() => vi.unstubAllGlobals());

const MIAMI = 'US-FL-MIAMI';
const VECINA = 'US-FL-VECINA';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: ORIGEN.lat + 5 / 111, lng: ORIGEN.lng, direccion: 'Destino' };
const alNorte = (km: number) => ({ lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng });

async function escenario(
  servicio: 'moto' | 'carro' = 'moto',
  extra: Record<string, unknown> = {},
  envolver?: (db: D1Database) => D1Database,
) {
  const enVivo: { zona: string; usuarios: string[] }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    if (u.includes('exp.host'))
      return Response.json({ data: (cuerpo as unknown[]).map(() => ({ status: 'ok' })) });
    const avisar = /\/zona\/([^/]+)\/avisar$/.exec(u);
    if (avisar)
      for (const a of (cuerpo as { avisos: { para: { usuarios: string[] } }[] }).avisos)
        enVivo.push({ zona: decodeURIComponent(avisar[1]!), usuarios: a.para.usuarios });
    return new Response('{}', { status: 200 });
  });
  const m = mundo(extra, { host: 'staging.tumbite.com', envolver });
  olvidarRadioOferta(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  // La ciudad vecina: una copia de Miami con otro nombre (su propia fila, su propio servicio).
  const { results: cols } = await m.DB.prepare("SELECT name FROM pragma_table_info('zonas')").all<{
    name: string;
  }>();
  const otras = cols.map((c) => c.name).filter((n) => n !== 'id' && n !== 'nombre');
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, ${otras.join(', ')}) SELECT ?, 'Vecina', ${otras.join(', ')} FROM zonas WHERE id = ?`,
  )
    .bind(VECINA, MIAMI)
    .run();
  const abrir = (zona: string, estado = 'disponible') =>
    m.llamar('PUT', `/datos/admin/servicios/${servicio}/zonas/${zona}`, { estado }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}`,
    { estado: 'disponible' },
    admin.token,
  );
  for (const zona of [MIAMI, VECINA]) {
    expect((await abrir(zona)).estado).toBe(200);
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio,
        zona,
        tarifa: { base: 100, porKm: 50, porMinuto: 5, minimo: 150 },
        motivo: 'Tarifa de prueba',
      },
      admin.token,
    );
  }
  const pareja = (encendido: boolean, a = MIAMI, b = VECINA, token = admin.token) =>
    m.llamar('PUT', '/datos/admin/ciudades-vecinas', { a, b, encendido }, token);
  const conductor = (km: number, zona: string) => conductorDeMoto(m, alNorte(km), zona, servicio);
  const cotizar = async () => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    expect(cot.estado).toBe(201);
    return cot.datos.cotizacion as { id: string; total: number; moneda: string };
  };
  const pedir = async () => {
    const cot = await cotizar();
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(v.estado).toBe(201);
    return { id: v.datos.viaje.id as string };
  };
  const repartir = () => repartirOperaciones({ DB: m.DB, ...m.extra } as unknown as Env, m.DB);
  const ofertas = async (id: string) =>
    (
      await m.DB.prepare('SELECT conductor_id FROM ofertas_operacion WHERE operacion_id = ?')
        .bind(id)
        .all<{ conductor_id: string }>()
    ).results.map((o) => o.conductor_id);
  const viaje = (id: string) =>
    m.DB.prepare('SELECT zona_id, estado_general, conductor_id FROM operaciones WHERE id = ?')
      .bind(id)
      .first<{ zona_id: string; estado_general: string; conductor_id: string | null }>();
  return {
    m,
    admin,
    cliente,
    abrir,
    pareja,
    conductor,
    cotizar,
    pedir,
    repartir,
    ofertas,
    viaje,
    enVivo,
  };
}

const disponibilidadEn = (e: Awaited<ReturnType<typeof escenario>>, zonaId: string) =>
  hayConductorCerca(e.m.DB, { ...alNorte(1), servicioId: 'moto', zonaId });

describe('C-CIUDADES-VECINAS: el reparto compartido entre dos ciudades', () => {
  it('apagada (de fábrica), el conductor de la vecina no recibe el viaje aunque esté al lado', async () => {
    const e = await escenario();
    await e.conductor(1, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([]);
  });

  it.each(['moto', 'carro'] as const)(
    'encendida, el de la vecina recibe y ACEPTA el viaje de %s; el viaje y el conductor conservan su ciudad',
    async (servicio) => {
      const e = await escenario(servicio);
      const c = await e.conductor(1, VECINA);
      expect((await e.pareja(true)).estado).toBe(200);
      const v = await e.pedir();
      await e.repartir();
      expect(await e.ofertas(v.id)).toEqual([c.id]);
      expect(await c.paso(v.id, 'aceptar')).toBe(200);
      expect(await e.viaje(v.id)).toEqual({
        zona_id: MIAMI,
        estado_general: 'asignada',
        conductor_id: c.id,
      });
      const f = await e.m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(c.id)
        .first<{ zona_id: string }>();
      expect(f?.zona_id).toBe(VECINA);
    },
  );

  it('vale en el otro sentido: un viaje de la vecina le llega al de la primera ciudad', async () => {
    const e = await escenario();
    await e.pareja(true);
    const v = await e.pedir();
    await e.m.DB.prepare('UPDATE operaciones SET zona_id = ? WHERE id = ?')
      .bind(VECINA, v.id)
      .run();
    const c = await e.conductor(1, MIAMI);
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([c.id]);
    expect(await c.paso(v.id, 'aceptar')).toBe(200);
  });

  it('compiten por cercanía, sin preferencia por la ciudad', async () => {
    const e = await escenario();
    await e.pareja(true);
    await e.conductor(3, MIAMI);
    const cerca = await e.conductor(1, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([cerca.id]);
  });

  it('y si el más cercano es el de la misma ciudad, es suyo', async () => {
    const e = await escenario();
    await e.pareja(true);
    const cerca = await e.conductor(1, MIAMI);
    await e.conductor(3, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([cerca.id]);
  });

  it('el radio no cambia: al de la vecina que está lejos no le llega', async () => {
    const e = await escenario();
    await e.pareja(true);
    await e.conductor(14, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([]);
  });

  it('el precio es el mismo con la pareja encendida', async () => {
    const e = await escenario();
    await e.conductor(1, VECINA);
    const antes = await e.cotizar();
    await e.pareja(true);
    const despues = await e.cotizar();
    expect(antes.total).toBeGreaterThan(0);
    expect(despues.total).toBe(antes.total);
    expect(despues.moneda).toBe(antes.moneda);
    // La tarifa dinámica sigue contando solo a los conductores de su ciudad.
    expect((await demandaYOferta(e.m.DB, 'moto', MIAMI)).oferta).toBe(0);
    expect((await demandaYOferta(e.m.DB, 'moto', VECINA)).oferta).toBe(1);
  });

  it('si el servicio está cerrado en su ciudad, tampoco recibe los viajes de la vecina', async () => {
    const e = await escenario();
    await e.pareja(true);
    await e.conductor(1, VECINA);
    await e.abrir(VECINA, 'suspendido');
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([]);
  });

  it('si se cierra el servicio en la ciudad del viaje, el vecino no recibe el viaje ya pedido', async () => {
    const e = await escenario();
    await e.pareja(true);
    // Se pide con la ciudad abierta y sin nadie cerca; se cierra, y entonces se conecta el vecino.
    const v = await e.pedir();
    await e.abrir(MIAMI, 'suspendido');
    const c = await e.conductor(1, VECINA);
    await e.repartir();
    await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token);
    expect(await e.ofertas(v.id)).toEqual([]);
    expect(await disponibilidadEn(e, MIAMI)).toBe(false);
  });

  it('si la cierran con la oferta en pantalla del vecino, ya no la puede tomar', async () => {
    const e = await escenario();
    await e.pareja(true);
    const c = await e.conductor(1, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([c.id]);
    await e.abrir(MIAMI, 'suspendido');
    expect(await c.paso(v.id, 'aceptar')).not.toBe(200);
    expect((await e.viaje(v.id))?.conductor_id).toBeNull();
  });

  it('solo une a las dos de la pareja: una tercera ciudad no entra', async () => {
    const e = await escenario();
    await e.pareja(true);
    await e.conductor(1, VECINA);
    const punto = { ...alNorte(1), servicioId: 'moto' };
    expect(await hayConductorCerca(e.m.DB, { ...punto, zonaId: MIAMI })).toBe(true);
    expect(await hayConductorCerca(e.m.DB, { ...punto, zonaId: 'US-FL-VECINA-2' })).toBe(false);
    expect(await hayConductorCerca(e.m.DB, { ...punto, zonaId: 'US-FL' })).toBe(false);
  });

  it('solo Moto y Carro: un envío o una carga no pasa a la vecina', async () => {
    const e = await escenario();
    await e.pareja(true);
    for (const s of ['envios', 'carga'] as const) {
      await e.m.DB.prepare("UPDATE servicios SET estado = 'disponible' WHERE id = ?").bind(s).run();
      for (const z of [MIAMI, VECINA])
        await e.m.llamar(
          'PUT',
          `/datos/admin/servicios/${s}/zonas/${z}`,
          { estado: 'disponible' },
          e.admin.token,
        );
      await conductorDeMoto(e.m, alNorte(1), VECINA, s);
      const p = { ...alNorte(1), servicioId: s };
      expect(await hayConductorCerca(e.m.DB, { ...p, zonaId: VECINA })).toBe(true);
      expect(await hayConductorCerca(e.m.DB, { ...p, zonaId: MIAMI })).toBe(false);
    }
  });

  it('la cotización, el pago móvil y el conductor de confianza miran las mismas ciudades', async () => {
    const e = await escenario();
    const c = await e.conductor(1, VECINA);
    const punto = { servicioId: 'moto', zonaId: MIAMI, lat: ORIGEN.lat, lng: ORIGEN.lng };
    await e.m.DB.prepare(
      'INSERT INTO conductores_confianza (cliente_id, conductor_id) VALUES (?, ?)',
    )
      .bind(e.cliente.id, c.id)
      .run();
    const confianza = () => conductorDeConfianzaParaPedir(e.m.DB, e.cliente.id, punto, undefined);
    expect((await disponibilidadCerca(e.m.DB, { ...punto, kmViaje: 5 })).hay).toBe(false);
    expect(await confianza()).toBeNull();
    await e.pareja(true);
    expect((await disponibilidadCerca(e.m.DB, { ...punto, kmViaje: 5 })).hay).toBe(true);
    expect(await confianza()).toBe(c.id);
    // Sin cuenta para recibir pago móvil sigue siendo que no (la pregunta corre con las dos ciudades).
    expect(
      await hayConductorQueRecibe(e.m.DB, {
        servicioId: 'moto',
        zonaId: MIAMI,
        pais: 'VE',
        metodo: 'pago_movil',
      }),
    ).toBe(false);
  });

  it('el conductor libre de la vecina que pregunta por sus ofertas mueve el viaje que tiene al lado', async () => {
    const e = await escenario();
    const v = await e.pedir();
    const c = await e.conductor(1, VECINA);
    const preguntar = () =>
      e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token);
    await preguntar();
    expect(await e.ofertas(v.id)).toEqual([]);
    await e.pareja(true);
    await preguntar();
    expect(await e.ofertas(v.id)).toEqual([c.id]);
  });

  it('la pregunta corta de Driver también mueve el viaje de la vecina', async () => {
    const e = await escenario();
    await e.m.llamar(
      'PUT',
      '/datos/admin/pregunta-corta',
      { app: 'driver', modo: 'todas', ciudades: [] },
      e.admin.token,
    );
    const v = await e.pedir();
    const c = await e.conductor(1, VECINA);
    const preguntar = () =>
      e.m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, c.token);
    expect((await preguntar()).estado).toBe(200);
    expect(await e.ofertas(v.id)).toEqual([]);
    await e.pareja(true);
    await preguntar();
    expect(await e.ofertas(v.id)).toEqual([c.id]);
  });

  it('el viaje directo con código encuentra al conductor de la vecina que está al lado', async () => {
    const e = await escenario();
    const c = await e.conductor(0.1, VECINA);
    await e.m.DB.prepare("UPDATE repartidores SET codigo = 'US-VEC-000428' WHERE usuario_id = ?")
      .bind(c.id)
      .run();
    const cot = await e.cotizar();
    const buscar = async () =>
      (
        await e.m.llamar(
          'GET',
          `/datos/viajes/conductor-directo?codigo=0428&cotizacionId=${cot.id}`,
          undefined,
          e.cliente.token,
        )
      ).estado;
    expect(await buscar()).toBe(404);
    await e.pareja(true);
    expect(await buscar()).toBe(200);
  });

  it('la oferta sale por el canal en vivo de la ciudad del conductor', async () => {
    const e = await escenario('moto', {
      TIEMPO_REAL_URL: 'https://vivo.test',
      AVISOS_LLAVE_ID: 'k',
      AVISOS_SECRETO: 'secreto-de-prueba',
    });
    await e.pareja(true);
    const c = await e.conductor(1, VECINA);
    await e.pedir();
    await e.repartir();
    expect(e.enVivo.filter((a) => a.usuarios.includes(c.id)).map((a) => a.zona)).toEqual([VECINA]);
  });

  it('ninguna consulta recorre a todos los conductores ni a todos los viajes: entra por la ciudad', async () => {
    const vistas = new Set<string>();
    const anotar = (db: D1Database): D1Database =>
      new Proxy(db, {
        get(real, cual) {
          const v = Reflect.get(real, cual) as unknown;
          if (cual === 'prepare')
            return (sql: string) => {
              if (sql.includes('reparto_vecinas:')) vistas.add(sql);
              return real.prepare(sql);
            };
          return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(real) : v;
        },
      });
    const e = await escenario('moto', {}, anotar);
    const db = anotar(e.m.DB);
    const c = await e.conductor(0.1, VECINA);
    await e.m.DB.prepare("UPDATE repartidores SET codigo = 'US-VEC-000428' WHERE usuario_id = ?")
      .bind(c.id)
      .run();
    const cot = await e.cotizar();
    await e.m.llamar(
      'GET',
      `/datos/viajes/conductor-directo?codigo=0428&cotizacionId=${cot.id}`,
      undefined,
      e.cliente.token,
    );
    const v = await e.pedir();
    await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token);
    await e.m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, c.token);
    await e.pareja(true);
    await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token);
    await c.paso(v.id, 'aceptar');
    const punto = { servicioId: 'moto', zonaId: MIAMI, lat: ORIGEN.lat, lng: ORIGEN.lng };
    await hayConductorCerca(db, punto);
    await hayConductorQueRecibe(db, { ...punto, pais: 'VE', metodo: 'pago_movil' });
    await conductorDeConfianzaParaPedir(db, e.cliente.id, punto, undefined);
    const malas: string[] = [];
    for (const sql of vistas) {
      const { results } = await e.m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .all<{ detail: string }>()
        .catch(async () => {
          const n = new Set(sql.match(/\?\d+/g)).size || (sql.match(/\?/g) ?? []).length;
          return e.m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`)
            .bind(...Array.from({ length: n }, () => null))
            .all<{ detail: string }>();
        });
      for (const { detail } of results)
        if (
          /usuarios_rol|^SCAN (u|d|o|k|r|e|usuarios|repartidores|operaciones|config)\b/.test(detail)
        )
          malas.push(`${detail} ← ${sql.replace(/\s+/g, ' ').slice(0, 90)}`);
    }
    expect(malas).toEqual([]);
    expect(vistas.size).toBeGreaterThanOrEqual(9);
  });

  it('al apagarla, el siguiente viaje ya no pasa a la vecina', async () => {
    const e = await escenario();
    await e.pareja(true);
    await e.pareja(false, VECINA, MIAMI);
    await e.conductor(1, VECINA);
    const v = await e.pedir();
    await e.repartir();
    expect(await e.ofertas(v.id)).toEqual([]);
    expect(await leerParejas(e.m.DB)).toEqual([{ a: MIAMI, b: VECINA, encendido: false }]);
  });
});

describe('C-CIUDADES-VECINAS: el interruptor', () => {
  it('solo el equipo lo cambia, queda en la auditoría y se ve una vez por pareja', async () => {
    const e = await escenario();
    const c = await e.conductor(1, MIAMI);
    expect((await e.pareja(true, MIAMI, VECINA, c.token)).estado).toBe(403);
    expect((await e.pareja(true, VECINA, MIAMI)).estado).toBe(200);
    const r = await e.m.llamar('GET', '/datos/admin/ciudades-vecinas', undefined, e.admin.token);
    expect(r.datos.parejas).toEqual([
      expect.objectContaining({ a: MIAMI, b: VECINA, encendido: true, nombreB: 'Vecina' }),
    ]);
    const n = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'ciudades_vecinas.cambiar'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('una ciudad de pruebas nunca se une con una real', async () => {
    const e = await escenario();
    const nombrar = (id: string, nombre: string) =>
      e.m.DB.prepare('UPDATE zonas SET nombre = ? WHERE id = ?').bind(nombre, id).run();
    await nombrar(VECINA, 'Vecina (pruebas)');
    expect((await e.pareja(true)).estado).toBe(422);
    expect(await leerParejas(e.m.DB)).toEqual([]);
    await nombrar(MIAMI, 'Miami (pruebas)');
    expect((await e.pareja(true)).estado).toBe(200);
    // Apagar siempre se puede, aunque después le cambien el nombre a una.
    await nombrar(MIAMI, 'Miami');
    expect((await e.pareja(false)).estado).toBe(200);
  });

  it('no acepta la misma ciudad dos veces, una que no existe ni dos países', async () => {
    const e = await escenario();
    expect((await e.pareja(true, MIAMI, MIAMI)).estado).toBe(422);
    expect((await e.pareja(true, MIAMI, 'US-FL-NO-EXISTE')).estado).toBe(404);
    await e.m.DB.prepare("UPDATE zonas SET pais = 'VE' WHERE id = ?").bind(VECINA).run();
    expect((await e.pareja(true)).estado).toBe(422);
    expect(await leerParejas(e.m.DB)).toEqual([]);
  });
});
