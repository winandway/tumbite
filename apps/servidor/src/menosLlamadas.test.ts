import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { mundoPago } from './pruebas/pagoComidaVe';

/**
 * C-MENOS-LLAMADAS (16 dic 2026, fase cero, cambio cinco) — todos los países.
 *
 * A la base le cuesta cada LLAMADA, no solo cada consulta: una consulta suelta es una llamada, y un
 * lote (`db.batch`) es una sola, lleve lo que lleve (documentación de Cloudflare D1). Lo que Driver
 * pregunta solo, cada pocos segundos, se pide en lotes: la ficha del conductor en una llamada y lo demás
 * a la vez con `agrupador.ts`. Esta prueba cuenta las llamadas de cada ruta de la vuelta de Driver y de
 * su ubicación: si alguien vuelve a pedir una cosa detrás de otra, se pone en rojo. Bajar un tope es
 * bueno; subirlo, no. Las respuestas no cambian: lo cuidan las pruebas de cada pantalla.
 *
 * El atajo de las ofertas de comida (repartir solo si hay algo que vencer o repartir) no puede saltarse
 * el reparto: lo cuidan las tres pruebas de abajo.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };

/** Lo que pide Driver conectado en cada vuelta (el orden de `apps/repartidor/src/Inicio.tsx`). */
const VUELTA_DRIVER = [
  '/datos/conductor/panel-servicios',
  '/datos/v1/flex/conductor/rutas',
  '/datos/repartidor/estado',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/actual',
  '/datos/conductor/operaciones/ofertas',
  '/datos/billetera',
] as const;

/** Llamadas de cada ruta de la vuelta (conductor libre, con un viaje ofrecido). */
export const TOPE_LLAMADAS: Record<(typeof VUELTA_DRIVER)[number], number> = {
  '/datos/conductor/panel-servicios': 4,
  '/datos/v1/flex/conductor/rutas': 2,
  '/datos/repartidor/estado': 3,
  '/datos/repartidor/ofertas': 3,
  '/datos/conductor/operaciones/actual': 2,
  '/datos/conductor/operaciones/ofertas': 2,
  // La billetera no se toca en este cambio (módulo congelado): su tope es el de hoy.
  '/datos/billetera': 7,
};
export const TOPE_VUELTA = 23;
/** Una ubicación que sí se guarda. */
export const TOPE_UBICACION = 11;

/**
 * Envuelve la base y cuenta, mientras `medir` corre, las llamadas (una por consulta suelta y una por
 * lote) y las consultas (las de dentro de cada lote, una por una).
 */
function contador(real: D1Database) {
  let contando = false;
  let llamadas = 0;
  let consultas = 0;
  const anotar = (n: number) => {
    if (!contando) return;
    llamadas += 1;
    consultas += n;
  };
  const REAL = new WeakMap<object, D1PreparedStatement>();
  const envolver = (st: D1PreparedStatement): D1PreparedStatement => {
    const w = {
      bind: (...v: unknown[]) => envolver(st.bind(...v)),
      first: (...a: unknown[]) => {
        anotar(1);
        return (st.first as (...x: unknown[]) => Promise<unknown>)(...a);
      },
      all: () => {
        anotar(1);
        return st.all();
      },
      run: () => {
        anotar(1);
        return st.run();
      },
      raw: (...a: unknown[]) => {
        anotar(1);
        return (st.raw as (...x: unknown[]) => Promise<unknown>)(...a);
      },
    };
    REAL.set(w, st);
    return w as unknown as D1PreparedStatement;
  };
  const db = {
    prepare: (sql: string) => envolver(real.prepare(sql)),
    batch: (lista: D1PreparedStatement[]) => {
      anotar(lista.length);
      return real.batch(lista.map((s) => REAL.get(s) ?? s));
    },
    exec: (sql: string) => real.exec(sql),
    dump: () => (real as unknown as { dump: () => Promise<ArrayBuffer> }).dump(),
    withSession: () => db,
  };
  return {
    db: db as unknown as D1Database,
    async medir<T>(hacer: () => Promise<T>) {
      llamadas = 0;
      consultas = 0;
      contando = true;
      try {
        const resultado = await hacer();
        return { resultado, llamadas, consultas };
      } finally {
        contando = false;
      }
    },
  };
}

/** Carro encendido en Miami, un conductor conectado al lado de la pasajera y su viaje pedido. */
async function vueltaConViaje() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  let medidor!: ReturnType<typeof contador>;
  const m = mundo(
    {},
    { host: 'staging.tumbite.com', envolver: (db) => (medidor = contador(db)).db },
  );
  await m.llamar('GET', '/datos/version');
  const admin = await m.cuenta('admin', 'Soporte de ejemplo');
  const cliente = await m.cuenta('cliente', 'Pasajera de ejemplo');
  for (const ruta of [
    '/datos/admin/servicios/carro',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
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
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion;
  const viaje = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(viaje.estado, JSON.stringify(viaje.datos)).toBeLessThan(300);
  return { m, medidor: () => medidor, cond };
}

const cambiosHechos = async (db: D1Database) =>
  Number((await db.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n);

describe('C-MENOS-LLAMADAS · lo que Driver pregunta solo va en lotes', () => {
  it('cada ruta de la vuelta y la ubicación caben en su tope de llamadas, y mirar no escribe', async () => {
    const { m, medidor, cond } = await vueltaConViaje();
    // Primera vuelta fuera de la cuenta: la oferta queda «vista» y se calientan las memorias del proceso.
    for (const ruta of VUELTA_DRIVER) await m.llamar('GET', ruta, undefined, cond.token);
    const antes = await cambiosHechos(m.DB);
    const porRuta = new Map<string, { llamadas: number; consultas: number; estado: number }>();
    for (const ruta of VUELTA_DRIVER) {
      const x = await medidor().medir(() => m.llamar('GET', ruta, undefined, cond.token));
      porRuta.set(ruta, {
        llamadas: x.llamadas,
        consultas: x.consultas,
        estado: x.resultado.estado,
      });
    }
    expect(await cambiosHechos(m.DB)).toBe(antes);
    // La ubicación: 333 m en 2 minutos (sin envejecer la anterior, el servidor la toma por un salto).
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-2 minutes') WHERE usuario_id = ?",
    )
      .bind(cond.id)
      .run();
    const nueva = { lat: ORIGEN.lat + 0.003, lng: ORIGEN.lng };
    const ubicacion = await medidor().medir(() => m.ubicar(cond.token, nueva));
    const guardada = await m.DB.prepare('SELECT lat FROM repartidores WHERE usuario_id = ?')
      .bind(cond.id)
      .first<{ lat: number }>();
    expect(guardada?.lat).toBeCloseTo(nueva.lat, 5);

    // Con MEDIR_LLAMADAS=1 deja las cifras de cada ruta en la salida (para bajar los topes).
    if (process.env.MEDIR_LLAMADAS)
      console.warn(
        'C-MENOS-LLAMADAS',
        JSON.stringify({ porRuta: Object.fromEntries(porRuta), ubicacion: ubicacion.llamadas }),
      );
    let vuelta = 0;
    for (const ruta of VUELTA_DRIVER) {
      const x = porRuta.get(ruta)!;
      expect(x.estado, ruta).toBe(200);
      expect(x.llamadas, ruta).toBeLessThanOrEqual(
        new Map(Object.entries(TOPE_LLAMADAS)).get(ruta)!,
      );
      vuelta += x.llamadas;
    }
    expect(vuelta).toBeLessThanOrEqual(TOPE_VUELTA);
    expect(ubicacion.llamadas).toBeLessThanOrEqual(TOPE_UBICACION);
  }, 120_000);
});

describe('C-MENOS-LLAMADAS · el atajo de las ofertas de comida no se salta el reparto', () => {
  it('un pedido que espera repartidor se le ofrece al que pregunta, en la misma respuesta', async () => {
    const p = await mundoPago(true);
    const rep = await p.conductor();
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    // Nadie lo repartió todavía: solo el reparto de esta pregunta puede ofrecérselo.
    const antes = await p.e.m.DB.prepare('SELECT COUNT(*) AS n FROM ofertas WHERE pedido_id = ?')
      .bind(id)
      .first<{ n: number }>();
    expect(Number(antes?.n)).toBe(0);
    expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
  }, 120_000);

  it('una oferta vencida se vence al preguntar, aunque no haya ningún pedido sin oferta', async () => {
    const p = await mundoPago(true);
    const rep = await p.conductor();
    const otro = await p.conductor('Otro conductor de ejemplo');
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    const ofrecida = (await p.ofertas(rep)).map((o) => o.id);
    expect(ofrecida).toContain(id);
    // Su oferta se quedó sin respuesta más allá de su plazo: la próxima pregunta de cualquiera la vence.
    await p.e.m.DB.prepare(
      "UPDATE ofertas SET creada_en = datetime('now', '-10 minutes') WHERE pedido_id = ? AND estado = 'ofrecida'",
    )
      .bind(id)
      .run();
    await p.ofertas(otro);
    const quedo = await p.e.m.DB.prepare(
      'SELECT estado FROM ofertas WHERE pedido_id = ? AND repartidor_id = ?',
    )
      .bind(id, rep.id)
      .first<{ estado: string }>();
    expect(quedo?.estado).toBe('vencida');
  }, 120_000);

  it('sin nada que vencer ni repartir, preguntar no escribe nada', async () => {
    const p = await mundoPago(true);
    const rep = await p.conductor();
    await p.ofertas(rep);
    const antes = await cambiosHechos(p.e.m.DB);
    expect(await p.ofertas(rep)).toEqual([]);
    expect(await cambiosHechos(p.e.m.DB)).toBe(antes);
  }, 120_000);
});
