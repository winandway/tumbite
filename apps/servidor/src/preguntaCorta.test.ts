import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cerrarSesionesDeConductor } from './sesion';
import { CONSULTAS_PREGUNTA_CORTA, PARTES_HUELLA_PEDIDO } from './preguntaCorta';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { mundoPago } from './pruebas/pagoComidaVe';
import { medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';
import { pegarEnArbol } from './sqlEnArbol';

/**
 * C-PREGUNTA-CORTA (16 dic 2026, fase cero, cambio seis) — todos los países · servidor.
 *
 * «¿Hay algo nuevo para mí?»: la sesión y lo de cada app en UNA llamada a la base con DOS consultas, y
 * una huella (`sello`) que cambia en la siguiente pregunta cuando llega algo nuevo. Mueve el reparto
 * como el sondeo de hoy. Interruptor por app y por ciudad; nace apagada. Mirar no escribe.
 */
afterEach(() => vi.unstubAllGlobals());

/** Tope de la pregunta corta: una llamada con dos consultas (la sesión y lo de la app). */
const TOPE_LLAMADAS = 1;
const TOPE_CONSULTAS = 2;
/** Filas que lee una pregunta con miles de pedidos de otras personas guardados (solo bajan). */
const TOPE_FILAS = new Map([
  ['driver', 130],
  ['restaurante', 80],
  ['panel', 80],
  ['cliente', 30],
]);

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const MIAMI = 'US-FL-MIAMI';
const EL_VIGIA = 'VE-MER-ELVIGIA';

/** Cuenta las llamadas (una por consulta suelta y una por lote) y las consultas, y anota cada SQL. */
function contador(real: D1Database) {
  let contando = false;
  let llamadas = 0;
  let consultas = 0;
  let sqls: string[] = [];
  const anotar = (n: number) => {
    if (!contando) return;
    llamadas += 1;
    consultas += n;
  };
  const REAL = new WeakMap<object, D1PreparedStatement>();
  const envolver = (st: D1PreparedStatement, sql: string): D1PreparedStatement => {
    const w = {
      bind: (...v: unknown[]) => envolver(st.bind(...v), sql),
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
    prepare: (sql: string) => {
      if (contando) sqls.push(sql);
      return envolver(real.prepare(sql), sql);
    },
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
      sqls = [];
      contando = true;
      try {
        const resultado = await hacer();
        return { resultado, llamadas, consultas, sqls };
      } finally {
        contando = false;
      }
    },
  };
}

type Mundo = ReturnType<typeof mundo>;
type Respuesta = {
  activa: boolean;
  sello: string | null;
  cadaMs: number;
  completoCadaMs: number;
  ubicacion?: { lat: number; lng: number; haceSegundos: number | null } | null;
};

const preguntar = async (m: Mundo, token: string | undefined, consulta: string) =>
  m.llamar('GET', `/datos/pregunta-corta?${consulta}`, undefined, token);
const sello = async (m: Mundo, token: string, consulta: string) => {
  const r = await preguntar(m, token, consulta);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return r.datos as Respuesta;
};
async function encender(
  m: Mundo,
  admin: string,
  app: string,
  modo: 'apagada' | 'ciudades' | 'todas',
  ciudades: string[] = [],
) {
  const r = await m.llamar('PUT', '/datos/admin/pregunta-corta', { app, modo, ciudades }, admin);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
}
const cambiosHechos = async (db: D1Database) =>
  Number((await db.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n);

/** Carro encendido en Miami (sitio de pruebas), con su tarifa. La pasajera pide cuando la prueba quiere. */
async function miami() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  let medidor!: ReturnType<typeof contador>;
  const m = mundo(
    {},
    { host: 'staging.tumbite.com', envolver: (db) => (medidor = contador(db)).db },
  );
  await m.llamar('GET', '/datos/version');
  const admin = await m.cuenta('admin', 'Soporte de ejemplo');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Pasajera de ejemplo');
  for (const ruta of [
    '/datos/admin/servicios/carro',
    `/datos/admin/servicios/carro/zonas/${MIAMI}`,
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: MIAMI,
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  async function pedirViaje() {
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBeLessThan(300);
    return v.datos.viaje.id as string;
  }
  return { m, medidor: () => medidor, admin, cliente, pedirViaje };
}

/** Comida en El Vigía (sitio de pruebas), contando las llamadas. */
async function comida() {
  let medidor!: ReturnType<typeof contador>;
  const p = await mundoPago(true, { envolver: (db) => (medidor = contador(db)).db });
  return { p, m: p.e.m, admin: p.e.admin.token, medidor: () => medidor };
}

describe('C-PREGUNTA-CORTA · una llamada a la base con dos consultas, y mirar no escribe', () => {
  it('Driver y la pasajera con su viaje: cada pregunta cabe en su tope y el sello no cambia sin novedades', async () => {
    const { m, medidor, admin, cliente, pedirViaje } = await miami();
    const cond = await conductorDeMoto(m, ORIGEN, MIAMI, 'carro');
    const viaje = await pedirViaje();
    await encender(m, admin.token, 'driver', 'ciudades', [MIAMI]);
    await encender(m, admin.token, 'cliente', 'todas');
    // Primera pregunta fuera de la cuenta: reparte lo que haya y calienta las memorias del proceso.
    const primero = await sello(m, cond.token, 'app=driver');
    const delViaje = await sello(m, cliente.token, `app=cliente&viaje=${viaje}`);
    expect(primero.activa).toBe(true);
    expect(delViaje.activa).toBe(true);
    const antes = await cambiosHechos(m.DB);
    for (const [token, consulta, esperado] of [
      [cond.token, 'app=driver', primero.sello],
      [cliente.token, `app=cliente&viaje=${viaje}`, delViaje.sello],
    ] as const) {
      const x = await medidor().medir(() => preguntar(m, token, consulta));
      expect(x.resultado.estado, consulta).toBe(200);
      expect((x.resultado.datos as Respuesta).sello, consulta).toBe(esperado);
      expect(x.llamadas, consulta).toBeLessThanOrEqual(TOPE_LLAMADAS);
      expect(x.consultas, consulta).toBeLessThanOrEqual(TOPE_CONSULTAS);
    }
    expect(await cambiosHechos(m.DB)).toBe(antes);
  }, 120_000);

  it('el restaurante (app y panel web) y el cliente con su pedido: también una llamada', async () => {
    const { p, m, admin, medidor } = await comida();
    for (const app of ['restaurante', 'panel', 'cliente']) await encender(m, admin, app, 'todas');
    const id = (await p.pedir()).datos.pedidoId as string;
    const consultas = [
      [p.r.dueno.token, 'app=restaurante'],
      [p.r.dueno.token, 'app=panel'],
      [p.e.cliente.token, `app=cliente&pedido=${id}`],
    ] as const;
    for (const [token, consulta] of consultas) await sello(m, token, consulta);
    const antes = await cambiosHechos(m.DB);
    for (const [token, consulta] of consultas) {
      const x = await medidor().medir(() => preguntar(m, token, consulta));
      expect(x.resultado.estado, consulta).toBe(200);
      expect((x.resultado.datos as Respuesta).activa, consulta).toBe(true);
      expect(x.llamadas, consulta).toBeLessThanOrEqual(TOPE_LLAMADAS);
      expect(x.consultas, consulta).toBeLessThanOrEqual(TOPE_CONSULTAS);
    }
    expect(await cambiosHechos(m.DB)).toBe(antes);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · lo nuevo sale en la siguiente pregunta', () => {
  it('Driver: un pedido de comida que espera repartidor se le ofrece en esa misma pregunta y cambia su sello', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'driver', 'ciudades', [EL_VIGIA]);
    const rep = await p.conductor();
    const s1 = (await sello(m, rep.token, 'app=driver')).sello;
    expect(await sello(m, rep.token, 'app=driver')).toMatchObject({ sello: s1 });
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    const s2 = (await sello(m, rep.token, 'app=driver')).sello;
    expect(s2).not.toBe(s1);
    // La oferta la hizo la pregunta corta (nadie más preguntó) y el sondeo completo la muestra igual.
    const oferta = await m.DB.prepare(
      "SELECT estado FROM ofertas WHERE pedido_id = ? AND repartidor_id = ? AND estado = 'ofrecida'",
    )
      .bind(id, rep.id)
      .first<{ estado: string }>();
    expect(oferta?.estado).toBe('ofrecida');
    expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
    expect((await sello(m, rep.token, 'app=driver')).sello).toBe(s2);
  }, 120_000);

  it('Driver: una oferta que hizo otro camino también cambia el sello en la siguiente pregunta', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'driver', 'todas');
    const rep = await p.conductor();
    const s1 = (await sello(m, rep.token, 'app=driver')).sello;
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    // El sondeo de siempre reparte (o el reloj): la pregunta corta solo tiene que verlo.
    expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
    expect((await sello(m, rep.token, 'app=driver')).sello).not.toBe(s1);
  }, 120_000);

  it('Driver: un viaje que busca conductor se le ofrece al conductor libre que pregunta', async () => {
    const { m, admin, pedirViaje } = await miami();
    await encender(m, admin.token, 'driver', 'todas');
    const viaje = await pedirViaje();
    const cond = await conductorDeMoto(m, ORIGEN, MIAMI, 'carro');
    // Si conectarse ya se lo ofreció, se vence: solo la pregunta corta puede ofrecérselo otra vez.
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(viaje).run();
    const s1 = (await sello(m, cond.token, 'app=driver')).sello;
    const ofrecida = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
    )
      .bind(viaje, cond.id)
      .first<{ n: number }>();
    expect(Number(ofrecida?.n)).toBe(1);
    // Ya con su oferta, la siguiente pregunta no cambia nada.
    expect((await sello(m, cond.token, 'app=driver')).sello).toBe(s1);
  }, 120_000);

  it('restaurante: un pedido nuevo cambia el sello del local en la app y en el panel web', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'restaurante', 'ciudades', [EL_VIGIA]);
    await encender(m, admin, 'panel', 'ciudades', [EL_VIGIA]);
    const a1 = (await sello(m, p.r.dueno.token, 'app=restaurante')).sello;
    const w1 = (await sello(m, p.r.dueno.token, 'app=panel')).sello;
    expect(a1).toBe(w1);
    await p.pedir();
    const a2 = (await sello(m, p.r.dueno.token, 'app=restaurante')).sello;
    expect(a2).not.toBe(a1);
    expect((await sello(m, p.r.dueno.token, 'app=panel')).sello).toBe(a2);
  }, 120_000);

  it('cliente: su pedido que avanza cambia el sello; el de otro no existe; sin repartidor en camino no hay ubicación', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'cliente', 'todas');
    const id = (await p.pedir()).datos.pedidoId as string;
    const c1 = await sello(m, p.e.cliente.token, `app=cliente&pedido=${id}`);
    expect(c1.ubicacion).toBeNull();
    expect((await p.aceptarRest(id)).estado).toBe(200);
    const c2 = await sello(m, p.e.cliente.token, `app=cliente&pedido=${id}`);
    expect(c2.sello).not.toBe(c1.sello);
    const otro = await m.cuenta('cliente', 'Otro cliente de ejemplo');
    const ajeno = await preguntar(m, otro.token, `app=cliente&pedido=${id}`);
    expect(ajeno.estado).toBe(404);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · lo que cambia en un pedido en curso o en una ruta Flex también se ve', () => {
  it('cambiarle la dirección a un pedido en curso cambia el sello del repartidor, del local y del cliente', async () => {
    const { p, m, admin } = await comida();
    for (const app of ['driver', 'restaurante', 'cliente']) await encender(m, admin, app, 'todas');
    const { id, rep } = await p.hastaPorPagar();
    const consultas = [
      [rep.token, 'app=driver'],
      [p.r.dueno.token, 'app=restaurante'],
      [p.e.cliente.token, `app=cliente&pedido=${id}`],
    ] as const;
    const antes = [];
    for (const [token, consulta] of consultas) antes.push((await sello(m, token, consulta)).sello);
    await m.DB.prepare('UPDATE pedidos SET direccion = ?, lat = lat + 0.001 WHERE id = ?')
      .bind('Otra dirección de ejemplo', id)
      .run();
    for (const [i, [token, consulta]] of consultas.entries())
      expect((await sello(m, token, consulta)).sello, consulta).not.toBe(antes[i]);
  }, 120_000);

  it('Driver: una ruta de Flex que le ofrecen cambia su sello', async () => {
    const { m, admin } = await miami();
    await encender(m, admin.token, 'driver', 'todas');
    const cond = await conductorDeMoto(m, ORIGEN, MIAMI, 'carro');
    const s1 = (await sello(m, cond.token, 'app=driver')).sello;
    await m.DB.prepare(
      "INSERT INTO empresas (id, nombre, pais, moneda, dueno_id) VALUES ('emp-prueba', 'Empresa de ejemplo', 'US', 'USD', ?)",
    )
      .bind(admin.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO rutas_flex (id, empresa_id, conductor_id, estado, modalidad) VALUES ('ruta-prueba', 'emp-prueba', ?, 'ofrecida', 'oferta')",
    )
      .bind(cond.id)
      .run();
    expect((await sello(m, cond.token, 'app=driver')).sello).not.toBe(s1);
  }, 120_000);

  it('restaurante: cerrar el local cambia su sello', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'restaurante', 'todas');
    const s1 = (await sello(m, p.r.dueno.token, 'app=restaurante')).sello;
    await m.DB.prepare('UPDATE restaurantes SET abierto = 1 - abierto WHERE id = ?')
      .bind(p.r.rid)
      .run();
    expect((await sello(m, p.r.dueno.token, 'app=restaurante')).sello).not.toBe(s1);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · el local ve llegar al repartidor y no pierde su señal (F0-8)', () => {
  it('el repartidor que llega a cinco minutos del local cambia su sello; moverse lejos, no', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'restaurante', 'todas');
    await encender(m, admin, 'panel', 'todas');
    const { id, rep } = await p.hastaPorPagar();
    const local = await m.DB.prepare('SELECT lat, lng FROM restaurantes WHERE id = ?')
      .bind(p.r.rid)
      .first<{ lat: number; lng: number }>();
    // Por la ruta de ubicación de Driver, como en la calle (una hora entre lectura y lectura).
    const ir = async (dLat: number) => {
      await m.envejecerGps(id, 3600);
      const r = await m.ubicar(rep.token, {
        lat: Number(local!.lat) + dLat,
        lng: Number(local!.lng),
      });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    };
    await ir(0.3);
    const lejos = (await sello(m, p.r.dueno.token, 'app=restaurante')).sello;
    await ir(0.25);
    expect((await sello(m, p.r.dueno.token, 'app=restaurante')).sello).toBe(lejos);
    // A un kilómetro: «llega en pocos minutos» (la alarma corta de la tableta).
    await ir(0.01);
    const cerca = (await sello(m, p.r.dueno.token, 'app=restaurante')).sello;
    expect(cerca).not.toBe(lejos);
    expect((await sello(m, p.r.dueno.token, 'app=panel')).sello).toBe(cerca);
  }, 120_000);

  it('la carga completa del local va dos veces dentro del plazo que lo pausa sin señal', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'restaurante', 'todas');
    expect((await sello(m, p.r.dueno.token, 'app=restaurante')).completoCadaMs).toBe(60_000);
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('pausa_sin_senal_minutos', '1') ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    ).run();
    expect((await sello(m, p.r.dueno.token, 'app=restaurante')).completoCadaMs).toBe(30_000);
    // Driver no depende de esa señal.
    await encender(m, admin, 'driver', 'todas');
    const rep = await p.conductor();
    expect((await sello(m, rep.token, 'app=driver')).completoCadaMs).toBe(60_000);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · con miles de pedidos guardados, la pregunta no recorre la historia', () => {
  it('cada app lee pocas filas y ninguna consulta recorre una tabla grande', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      { STRIPE_SECRET_KEY: 'sk_test_x' },
      { host: 'staging.tumbite.com', envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    const admin = await m.cuenta('admin', 'Soporte de ejemplo');
    await m.hacerDueno(admin.id);
    for (const app of ['driver', 'restaurante', 'panel', 'cliente'])
      await encender(m, admin.token, app, 'todas');
    const rep = await m.cuenta('repartidor', 'Repartidor de ejemplo');
    const dueno = await m.cuenta('restaurante', 'Local de ejemplo');
    const cliente = await m.cuenta('cliente', 'Cliente de ejemplo');
    // Un pedido en camino de cada uno, entre los miles guardados de los demás.
    await m.DB.prepare("UPDATE pedidos SET repartidor_id = ? WHERE id = 'vol-p-17'")
      .bind(rep.id)
      .run();
    await m.DB.prepare("UPDATE restaurantes SET dueno_id = ? WHERE id = 'vol-r-8'")
      .bind(dueno.id)
      .run();
    await m.DB.prepare("UPDATE pedidos SET cliente_id = ? WHERE id = 'vol-p-7'")
      .bind(cliente.id)
      .run();
    const consultas = [
      [rep.token, 'app=driver'],
      [dueno.token, 'app=restaurante'],
      [dueno.token, 'app=panel'],
      [cliente.token, 'app=cliente&pedido=vol-p-7'],
    ] as const;
    for (const [token, consulta] of consultas) await sello(m, token, consulta);
    for (const [token, consulta] of consultas) {
      const x = await medidor.medir(() => preguntar(m, token, consulta));
      expect(x.resultado.estado, consulta).toBe(200);
      // Con MEDIR_LECTURAS=1 (y --silent=false) deja las filas de cada app en la salida.
      if (process.env.MEDIR_LECTURAS)
        console.warn(
          consulta,
          x.total,
          JSON.stringify(x.lecturas.map((l) => [l.filas, l.escaneos])),
        );
      // Recorrer lo que arma la propia consulta (el local de la persona, «mio») no lee ninguna tabla.
      const recorridos = x.lecturas.flatMap((l) =>
        l.escaneos.filter((e) => !/ \(0\)$/.test(e)).map((e) => `${e}: ${l.sql}`),
      );
      expect(recorridos, consulta).toEqual([]);
      expect(
        x.total,
        `${consulta}: ${x.lecturas.map((l) => `${l.filas} ${l.sql}`).join('\n')}`,
      ).toBeLessThanOrEqual(TOPE_FILAS.get(/^app=(\w+)/.exec(consulta)![1]!)!);
    }
  }, 180_000);
});

describe('C-PREGUNTA-CORTA · el interruptor por app y por ciudad', () => {
  it('nace apagada: contesta activa false y no reparte nada', async () => {
    const { p, m } = await comida();
    const rep = await p.conductor();
    const id = (await p.pedir()).datos.pedidoId as string;
    expect((await p.aceptarRest(id)).estado).toBe(200);
    const r = await sello(m, rep.token, 'app=driver');
    expect(r).toMatchObject({ activa: false, sello: null, cadaMs: 5000, completoCadaMs: 60000 });
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM ofertas WHERE pedido_id = ?')
      .bind(id)
      .first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  }, 120_000);

  it('encendida en otra ciudad o para otra app, aquí sigue apagada', async () => {
    const { p, m, admin } = await comida();
    const rep = await p.conductor();
    await encender(m, admin, 'driver', 'ciudades', [MIAMI]);
    await encender(m, admin, 'restaurante', 'todas');
    expect((await sello(m, rep.token, 'app=driver')).activa).toBe(false);
    expect((await sello(m, p.r.dueno.token, 'app=panel')).activa).toBe(false);
    expect((await sello(m, p.r.dueno.token, 'app=restaurante')).activa).toBe(true);
    await encender(m, admin, 'driver', 'ciudades', [MIAMI, EL_VIGIA]);
    expect((await sello(m, rep.token, 'app=driver')).activa).toBe(true);
    await encender(m, admin, 'driver', 'apagada');
    expect((await sello(m, rep.token, 'app=driver')).activa).toBe(false);
  }, 120_000);

  it('Configuración: valida las ciudades, guarda por app y queda en la auditoría; solo el equipo', async () => {
    const { p, m, admin } = await comida();
    const mal = await m.llamar(
      'PUT',
      '/datos/admin/pregunta-corta',
      { app: 'driver', modo: 'ciudades', ciudades: ['XX-NO-EXISTE'] },
      admin,
    );
    expect(mal.estado).toBe(400);
    const vacia = await m.llamar(
      'PUT',
      '/datos/admin/pregunta-corta',
      { app: 'driver', modo: 'ciudades', ciudades: [] },
      admin,
    );
    expect(vacia.estado).toBe(400);
    await encender(m, admin, 'driver', 'ciudades', [EL_VIGIA, EL_VIGIA]);
    const leido = await m.llamar('GET', '/datos/admin/pregunta-corta', undefined, admin);
    expect(leido.datos.apps).toMatchObject({
      driver: { modo: 'ciudades', ciudades: [EL_VIGIA] },
      restaurante: { modo: 'apagada' },
      panel: { modo: 'apagada' },
      cliente: { modo: 'apagada' },
    });
    const anotado = await m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'pregunta_corta.cambiar' ORDER BY rowid DESC LIMIT 1",
    ).first<{ despues_json: string }>();
    expect(JSON.parse(anotado?.despues_json ?? '{}')).toEqual({
      modo: 'ciudades',
      ciudades: [EL_VIGIA],
    });
    const cliente = await m.llamar(
      'GET',
      '/datos/admin/pregunta-corta',
      undefined,
      p.e.cliente.token,
    );
    expect(cliente.estado).toBe(403);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · la sesión, como en todas las rutas', () => {
  it('sin sesión, cerrada en otro teléfono o con la app equivocada', async () => {
    const { p, m, admin } = await comida();
    await encender(m, admin, 'driver', 'todas');
    const rep = await p.conductor();
    expect((await preguntar(m, undefined, 'app=driver')).estado).toBe(401);
    expect((await preguntar(m, rep.token, 'app=restaurante')).estado).toBe(403);
    expect((await preguntar(m, rep.token, 'app=cliente')).estado).toBe(400);
    await cerrarSesionesDeConductor(m.DB, rep.id);
    const corta = await preguntar(m, rep.token, 'app=driver');
    const normal = await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    expect(corta.estado).toBe(401);
    expect(corta.datos).toEqual(normal.datos);
    expect(corta.datos.motivo).toBe('otro_telefono');
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · la lista de servicios que se muestra se guarda un minuto', () => {
  it('el panel de servicios de Driver no la vuelve a leer, y un cambio del equipo la olvida en el acto', async () => {
    const { m, medidor, admin } = await miami();
    const cond = await conductorDeMoto(m, ORIGEN, MIAMI, 'carro');
    const leeLaLista = async () =>
      (
        await medidor().medir(() =>
          m.llamar('GET', '/datos/conductor/panel-servicios', undefined, cond.token),
        )
      ).sqls.some((q) => q.includes('FROM servicios s') && q.includes('servicios_zona'));
    expect(await leeLaLista()).toBe(true);
    expect(await leeLaLista()).toBe(false);
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/carro/zonas/${MIAMI}`,
      { estado: 'disponible' },
      admin.token,
    );
    expect(await leeLaLista()).toBe(true);
  }, 120_000);
});

describe('C-PREGUNTA-CORTA · encendida, las apps de hoy siguen igual', () => {
  /** La forma de una respuesta: sus llaves y tipos en todos los niveles (los valores cambian con la hora). */
  const forma = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(forma);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, forma((v as Record<string, unknown>)[k])]),
      );
    return v === null ? null : typeof v;
  };

  it('Driver, Merchant y la app Divoox que no la preguntan reciben lo mismo con la pregunta corta encendida en todas', async () => {
    const { p, m, admin } = await comida();
    const { rep } = await p.hastaPorPagar();
    const rutas: [string, string][] = [
      ...[
        '/datos/conductor/panel-servicios',
        '/datos/v1/flex/conductor/rutas',
        '/datos/repartidor/estado',
        '/datos/repartidor/ofertas',
        '/datos/conductor/operaciones/actual',
        '/datos/conductor/operaciones/ofertas',
        '/datos/billetera',
      ].map((ruta): [string, string] => [ruta, rep.token]),
      ['/datos/restaurante/pedidos', p.r.dueno.token],
      ['/datos/mis-pedidos', p.e.cliente.token],
    ];
    const leer = async () => {
      const vistas: unknown[] = [];
      for (const [ruta, token] of rutas) {
        const r = await m.llamar('GET', ruta, undefined, token);
        vistas.push([ruta, r.estado, forma(r.datos)]);
      }
      return vistas;
    };
    await leer(); // el sondeo de siempre reparte lo que tenga pendiente antes de comparar
    const antes = await leer();
    for (const app of ['driver', 'restaurante', 'panel', 'cliente'])
      await encender(m, admin, app, 'todas');
    expect(await leer()).toEqual(antes);
    // Y la app que sí la sabe usar la ve encendida en la pregunta siguiente.
    expect((await sello(m, rep.token, 'app=driver')).activa).toBe(true);
  }, 120_000);

  it('solo la pregunta corta lee su interruptor: ninguna otra pieza del servidor lo mira', () => {
    const raiz = new URL('.', import.meta.url).pathname;
    const quienes: string[] = [];
    const recorrer = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const ruta = join(dir, e.name);
        if (e.isDirectory()) recorrer(ruta);
        else if (
          e.name.endsWith('.ts') &&
          !e.name.endsWith('.test.ts') &&
          // La lista de la mudanza la nombra para copiarla a la base del estado: no la lee ni decide.
          e.name !== 'mudanza.ts' &&
          /pregunta_corta|CLAVE_PREGUNTA_CORTA/.test(readFileSync(ruta, 'utf8'))
        )
          quienes.push(relative(raiz, ruta));
      }
    };
    recorrer(raiz);
    expect(quienes).toEqual(['preguntaCorta.ts']);
  });
});

describe('C-LIMITE-PROFUNDIDAD · cada consulta de la pregunta corta cabe en los cien niveles de D1', () => {
  // En producción, la de Driver y la del restaurante (app y panel web) pedían 119 niveles y fallaban
  // en cada pregunta; la base de pruebas aceptaba mil y no lo veía. Con la huella en árbol: 58 y 40.
  it('las cuatro consultas se preparan en la base con el límite de D1, sin datos', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/version'); // arma el esquema completo, con sus vistas
    for (const [app, sql] of Object.entries(CONSULTAS_PREGUNTA_CORTA)) {
      const st = m.DB.prepare(sql);
      const lectura =
        app === 'pedido' || app === 'viaje' ? st.bind('sesion', 'id') : st.bind('sesion');
      await expect(lectura.all(), app).resolves.toBeTruthy();
    }
  });

  // C-SONDEO-LIVIANO (18 dic 2026): sin MATERIALIZED, SQLite copiaba la sesión dentro de cada
  // subconsulta y la pregunta del Driver la buscaba trece veces; era el 59 % del tiempo de la base.
  it('cada consulta busca la sesión una sola vez', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/version');
    for (const [app, sql] of Object.entries(CONSULTAS_PREGUNTA_CORTA)) {
      const st = m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`);
      const plan = await (
        app === 'pedido' || app === 'viaje' ? st.bind('sesion', 'id') : st.bind('sesion')
      ).all<{ detail: string }>();
      const veces = plan.results.filter((r) => /sesiones/.test(r.detail)).length;
      expect(veces, app).toBe(1);
    }
  });

  it('C-SONDEO-LIVIANO · la pregunta de Driver se prepara liviana: sin la vista de elegibles adentro', async () => {
    // En D1 cada pregunta corta se vuelve a preparar: con la vista de los conductores elegibles adentro,
    // prepararla eran 1.638 instrucciones y unos 2,6 ms de la base en cada sondeo, aunque no hubiera viaje
    // ninguno (medido en la vista previa el 18 dic 2026). El viaje que mover se pregunta aparte.
    const m = mundo();
    await m.llamar('GET', '/datos/version');
    expect(CONSULTAS_PREGUNTA_CORTA.driver).not.toMatch(/conductores_elegibles/);
    const plan = await m.DB.prepare(`EXPLAIN ${CONSULTAS_PREGUNTA_CORTA.driver}`)
      .bind('sesion')
      .all();
    expect(plan.results.length).toBeLessThanOrEqual(950);
  });

  it('la huella del pedido pegada en árbol da el mismo texto que pegada en fila (el sello no cambia)', async () => {
    const { p, m } = await comida();
    const id = (await p.pedir()).datos.pedidoId as string;
    await m.DB.prepare(
      "UPDATE pedidos SET notas = 'Sin cebolla', apto = '4B', propina = 150 WHERE id = ?",
    )
      .bind(id)
      .run();
    const f = await m.DB.prepare(
      `SELECT ${PARTES_HUELLA_PEDIDO.join(' || ')} AS fila, ${pegarEnArbol(PARTES_HUELLA_PEDIDO)} AS arbol
         FROM pedidos p WHERE p.id = ?`,
    )
      .bind(id)
      .first<{ fila: string | null; arbol: string | null }>();
    expect(f?.arbol).toContain(':Sin cebolla:');
    expect(f?.arbol).toBe(f?.fila);
  }, 120_000);
});
