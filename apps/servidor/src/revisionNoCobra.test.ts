import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-REVISION-NO-COBRA (1 dic 2026, expediente de Apple, «CLIENTES-NO-COBRA»): un cliente real
 * NUNCA paga en el comercio de revisión de las tiendas («Divoox Review Kitchen», marca
 * `revision_sin_senal = 1`, o cualquier comercio cuyo dueño sea cuenta de revisión). Esta prueba
 * recorre cada vía por la que un cobro podría nacer, con un Stripe de mentira que cuenta cada
 * llamada: la cuenta normal nunca provoca UNA sola llamada a Stripe ni deja un pedido guardado.
 * Todos los países.
 */
type Llamada = { metodo: string; url: string };

function stripeContador() {
  const llamadas: Llamada[] = [];
  let n = 0;
  vi.stubGlobal('fetch', async (url: string, init?: { method?: string }) => {
    const metodo = (init?.method ?? 'GET').toUpperCase();
    llamadas.push({ metodo, url: String(url) });
    const u = String(url);
    if (u.includes('/customer_sessions')) return Response.json({ client_secret: 'cs_test_x' });
    if (u.includes('/customers')) return Response.json({ id: 'cus_test_1' });
    if (u.includes('/payment_intents')) {
      const id = u.match(/payment_intents\/([^/?]+)/)?.[1] ?? `pi_test_${++n}`;
      return Response.json({
        id,
        client_secret: `${id}_secret_x`,
        status: metodo === 'POST' && u.endsWith('/cancel') ? 'canceled' : 'requires_payment_method',
      });
    }
    return Response.json({});
  });
  const aStripe = () => llamadas.filter((l) => l.url.includes('stripe'));
  return { llamadas, aStripe };
}

const MENSAJE_EN = 'only for app store review';

type M = ReturnType<typeof mundo>;

/** Un comercio aprobado y abierto con un plato; `revision` lo marca como el de las tiendas. */
async function comercio(
  m: M,
  admin: { token: string },
  nombre: string,
  opciones: { revision: boolean; duenoRevisor?: boolean },
) {
  const dueno = await m.cuenta('restaurante');
  const r = await m.llamar(
    'PUT',
    '/datos/mi-restaurante',
    { ...RESTAURANTE_BASE, nombre },
    dueno.token,
  );
  const rid = r.datos.restaurante.id as string;
  await m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado: 'aprobado' }, admin.token);
  const p = await m.llamar(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: `Pizza ${nombre}`, precioCentavos: 1400 },
    dueno.token,
  );
  await m.abrir(dueno.token);
  if (opciones.revision)
    await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 1 WHERE id = ?')
      .bind(rid)
      .run();
  if (opciones.duenoRevisor)
    await m.DB.prepare(
      "INSERT INTO revisores (correo, rol) SELECT correo, 'restaurante' FROM usuarios WHERE id = ?",
    )
      .bind(dueno.id)
      .run();
  return {
    rid,
    platoId: p.datos.plato.id as string,
    pedido: {
      restauranteId: rid,
      lineas: [{ platoId: p.datos.plato.id, cantidad: 1 }],
      propinaCentavos: 0,
      direccion: '200 Calle Prueba, Miami',
      lat: 25.78,
      lng: -80.2,
    },
  };
}

async function escenario() {
  const m = mundo({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PUBLISHABLE_KEY: 'pk_test_x' });
  const admin = await m.cuenta('admin');
  const normal = await m.cuenta('cliente');
  const revisor = await m.cuenta('cliente');
  await m.confirmarCorreo(revisor.id);
  await m.DB.prepare(
    "INSERT INTO revisores (correo, rol) SELECT correo, 'cliente' FROM usuarios WHERE id = ?",
  )
    .bind(revisor.id)
    .run();
  const cocina = await comercio(m, admin, 'Divoox Review Kitchen', { revision: true });
  const comun = await comercio(m, admin, 'Sabor Comun', { revision: false });
  return { m, admin, normal, revisor, cocina, comun };
}

const cuenta = async (m: M, sql: string, ...args: unknown[]) =>
  Number(
    (
      await m.DB.prepare(sql)
        .bind(...args)
        .first<{ n: number }>()
    )?.n ?? 0,
  );
const pedidosDe = (m: M, rid: string) =>
  cuenta(m, 'SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ?', rid);

const LISTA = '/datos/restaurantes?lat=25.77&lng=-80.19';

describe('C-REVISION-NO-COBRA: el comercio de revisión nunca cobra a una cuenta real', () => {
  afterEach(() => vi.unstubAllGlobals());

  // Vía 1a: listado.
  it('1a. el listado no lo muestra a una cuenta normal (sí a sin cuenta y a revisión)', async () => {
    const { m, normal, revisor, cocina, comun } = await escenario();
    const ids = async (t?: string) =>
      ((await m.llamar('GET', LISTA, undefined, t)).datos.restaurantes as { id: string }[]).map(
        (x) => x.id,
      );
    expect(await ids(normal.token)).not.toContain(cocina.rid);
    expect(await ids(normal.token)).toContain(comun.rid);
    expect(await ids()).toContain(cocina.rid);
    expect(await ids(revisor.token)).toContain(cocina.rid);
  });

  // Vía 1b: búsqueda (restaurantes y platos).
  it('1b. la búsqueda no lo muestra a una cuenta normal, ni sus platos', async () => {
    const { m, normal, revisor, cocina } = await escenario();
    const buscar = async (q: string, t?: string) =>
      (await m.llamar('GET', `/datos/buscar?q=${q}&lat=25.77&lng=-80.19`, undefined, t)).datos;
    const rest = (d: { restaurantes: { id: string }[] }) => d.restaurantes.map((x) => x.id);
    const plat = (d: { platos: { restauranteId: string }[] }) =>
      d.platos.map((x) => x.restauranteId);
    // Por nombre del comercio y por nombre del plato.
    expect(rest(await buscar('Review', normal.token))).not.toContain(cocina.rid);
    expect(plat(await buscar('Pizza', normal.token))).not.toContain(cocina.rid);
    // El revisor y quien explora sin cuenta lo siguen viendo, como pide la revisión de las tiendas.
    expect(rest(await buscar('Review', revisor.token))).toContain(cocina.rid);
    expect(plat(await buscar('Pizza', revisor.token))).toContain(cocina.rid);
    expect(rest(await buscar('Review'))).toContain(cocina.rid);
  });

  // Vías 2 y 6: ficha y menú por enlace directo (y deep link): se abren, pero NO se puede pagar.
  it('2/6. la ficha y las franjas por enlace directo se abren, pero de ahí no se llega a cobrar', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    const ficha = await m.llamar(
      'GET',
      `/datos/restaurantes/${cocina.rid}`,
      undefined,
      normal.token,
    );
    expect(ficha.estado).toBe(200); // pública y guardada en caché a propósito: lo protegido es el pedido
    expect(
      (await m.llamar('GET', `/datos/restaurantes/${cocina.rid}/franjas`, undefined, normal.token))
        .estado,
    ).toBe(200);
    // Lo que sigue al deep link: pedir con lo que la ficha mostró.
    const pedir = await m.llamar('POST', '/datos/pedidos', cocina.pedido, normal.token);
    expect(pedir.estado).toBe(409);
    expect(pedir.datos.error).toContain(MENSAJE_EN);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, cocina.rid)).toBe(0);
  });

  // Vía 3 + 4 (creación del cobro): ninguna variante del pedido llega a Stripe.
  it('3/4. crear el pedido: tarjeta, en mano, saldo, programado y con total viejo: 409 sin Stripe', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    const franjas = (
      await m.llamar('GET', `/datos/restaurantes/${cocina.rid}/franjas`, undefined, normal.token)
    ).datos.franjas as { inicio: string }[];
    const variantes: Record<string, unknown>[] = [
      {},
      { metodoPago: 'tarjeta', usarSaldoRegalo: true },
      { metodoPago: 'efectivo' },
      { metodoPago: 'transferencia_repartidor', usarSaldoDivoox: true },
      { totalEsperado: 1 }, // carrito viejo con un total que ya no cuadra
      { entrega: 'recoger' },
      ...(franjas[0] ? [{ programadoPara: franjas[0].inicio }] : []),
    ];
    for (const v of variantes) {
      const r = await m.llamar('POST', '/datos/pedidos', { ...cocina.pedido, ...v }, normal.token);
      expect(r.estado, JSON.stringify(v)).toBeGreaterThanOrEqual(400);
      expect(r.estado, JSON.stringify(v)).toBeLessThan(500);
    }
    // La variante clásica (y la programada, si hay franja) responde con el aviso de la revisión.
    for (const v of [{}, ...(franjas[0] ? [{ programadoPara: franjas[0].inicio }] : [])]) {
      const r = await m.llamar('POST', '/datos/pedidos', { ...cocina.pedido, ...v }, normal.token);
      expect(r.estado).toBe(409);
      expect(r.datos.error).toContain(MENSAJE_EN);
    }
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, cocina.rid)).toBe(0);
    expect(
      await cuenta(m, "SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'pago_pendiente'"),
    ).toBe(0);
  });

  // Vía 5: carritos viejos guardados en el teléfono.
  it('5. un carrito viejo (platos borrados, total viejo, otra dirección) tampoco llega a cobrar', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    const viejo = {
      ...cocina.pedido,
      lineas: [
        { platoId: cocina.platoId, cantidad: 3 },
        { platoId: 'plato-que-ya-no-existe', cantidad: 1 },
      ],
      totalEsperado: 99999,
      direccion: 'Otra calle, Otra ciudad',
    };
    const r = await m.llamar('POST', '/datos/pedidos', viejo, normal.token);
    expect(r.estado).toBeGreaterThanOrEqual(400);
    expect(r.estado).toBeLessThan(500);
    // El carrito bueno de esa misma cuenta da el aviso claro, no un error genérico.
    const bueno = await m.llamar('POST', '/datos/pedidos', cocina.pedido, normal.token);
    expect(bueno.estado).toBe(409);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, cocina.rid)).toBe(0);
  });

  // Vía 7: reintentos y peticiones repetidas.
  it('7. el mismo pedido repetido muchas veces (y a la vez) nunca crea cobro ni pedido', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    const todas = await Promise.all(
      Array.from({ length: 6 }, () =>
        m.llamar('POST', '/datos/pedidos', cocina.pedido, normal.token),
      ),
    );
    for (const r of todas) expect(r.estado).toBe(409);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, cocina.rid)).toBe(0);
  });

  it('7b. quien SÍ puede pedir (revisión) y repite el pedido recibe el mismo cobro, no dos', async () => {
    const llamadas = stripeContador();
    const { m, revisor, cocina } = await escenario();
    const a = await m.llamar('POST', '/datos/pedidos', cocina.pedido, revisor.token);
    const b = await m.llamar('POST', '/datos/pedidos', cocina.pedido, revisor.token);
    expect(a.estado).toBe(201);
    expect(b.estado).toBe(201);
    expect(b.datos.pedidoId).toBe(a.datos.pedidoId);
    expect(
      llamadas.aStripe().filter((l) => l.metodo === 'POST' && l.url.endsWith('/payment_intents')),
    ).toHaveLength(1);
    expect(
      await cuenta(m, "SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'pago_pendiente'"),
    ).toBe(1);
  });

  // Vía 4 (las demás rutas de Stripe): solo operan sobre un pedido guardado; sin pedido, nada que cobrar.
  it('4b. propina, cambio de dirección, ajuste y repetir sobre un pedido que no existe: 404 y cero Stripe', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    const fantasma = 'pedido-que-nunca-existio';
    const r = [
      await m.llamar('POST', `/datos/pedidos/${fantasma}/propina`, { centavos: 500 }, normal.token),
      await m.llamar(
        'PATCH',
        `/datos/pedidos/${fantasma}/direccion`,
        { direccion: '300 Otra Calle, Miami', lat: 25.7, lng: -80.2, aceptarTotal: true },
        normal.token,
      ),
      await m.llamar('GET', `/datos/pedidos/${fantasma}/repetir`, undefined, normal.token),
      await m.llamar('GET', `/datos/pedidos/${fantasma}`, undefined, normal.token),
    ];
    for (const x of r) expect([403, 404]).toContain(x.estado);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, cocina.rid)).toBe(0);
  });

  it('4c. la captura, el rescate de cobros a medias y la conciliación no encuentran nada que cobrar', async () => {
    const llamadas = stripeContador();
    const { m, normal, cocina } = await escenario();
    await m.llamar('POST', '/datos/pedidos', cocina.pedido, normal.token); // rechazado
    // Lo que el reloj recorre son filas de `pedidos` abiertas con su cobro: para este comercio no hay.
    expect(
      await cuenta(
        m,
        "SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ? AND (stripe_sesion IS NOT NULL OR estado <> 'cancelado')",
        cocina.rid,
      ),
    ).toBe(0);
    expect(llamadas.aStripe()).toHaveLength(0);
  });

  // Vía 8: pedido de prueba del restaurante (propia tabla, sin cliente, sin cobro).
  it('8. el «pedido de prueba» del restaurante nunca llama a Stripe ni toca `pedidos`', async () => {
    const llamadas = stripeContador();
    const m = mundo({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PUBLISHABLE_KEY: 'pk_test_x' });
    const dueno = await m.cuenta('restaurante');
    const admin = await m.cuenta('admin');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const rid = r.datos.restaurante.id as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    await m.abrir(dueno.token);
    await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Pizza', precioCentavos: 900 },
      dueno.token,
    );
    const id = (await m.llamar('POST', '/datos/restaurante/pedido-prueba', {}, dueno.token)).datos
      .pedido.id as string;
    for (const ruta of ['aceptar', 'listo', 'terminar-prueba'])
      await m.llamar(
        'POST',
        `/datos/restaurante/pedidos/${id}/${ruta}`,
        { minutos: 15 },
        dueno.token,
      );
    // Y un cliente no puede cobrar sobre ese pedido de mentira.
    const cliente = await m.cuenta('cliente');
    const x = await m.llamar(
      'POST',
      `/datos/pedidos/${id}/propina`,
      { centavos: 500 },
      cliente.token,
    );
    expect([403, 404]).toContain(x.estado);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await cuenta(m, 'SELECT COUNT(*) AS n FROM pedidos')).toBe(0);
    expect(await cuenta(m, 'SELECT COUNT(*) AS n FROM pedidos_prueba')).toBe(1);
  });

  // Cualquier otro comercio de prueba de las tiendas (por ejemplo «Divoox Review Market»): su dueño es
  // una cuenta de revisión aunque nadie le puso la marca `revision_sin_senal`.
  it('9. un comercio de las tiendas SIN la marca, pero de un dueño de revisión, tampoco cobra a una cuenta normal', async () => {
    const llamadas = stripeContador();
    const { m, admin, normal } = await escenario();
    const mercado = await comercio(m, admin, 'Divoox Review Market', {
      revision: false,
      duenoRevisor: true,
    });
    const r = await m.llamar('POST', '/datos/pedidos', mercado.pedido, normal.token);
    expect(r.estado).toBe(409);
    expect(llamadas.aStripe()).toHaveLength(0);
    expect(await pedidosDe(m, mercado.rid)).toBe(0);
  });

  it('un comercio normal sigue vendiendo a una cuenta normal (la protección no estorba)', async () => {
    const llamadas = stripeContador();
    const { m, normal, comun } = await escenario();
    const r = await m.llamar('POST', '/datos/pedidos', comun.pedido, normal.token);
    expect(r.estado).toBe(201);
    expect(llamadas.aStripe().some((l) => l.url.endsWith('/payment_intents'))).toBe(true);
  });
});

/**
 * Candado de código: el único lugar que guarda un pedido de cliente real es `POST /pedidos`, que es
 * donde vive la protección. Si alguien agrega otra vía que cree un cobro o un pedido para un
 * restaurante, esta prueba se pone en rojo y obliga a decidir si necesita la misma protección.
 */
describe('C-REVISION-NO-COBRA: no nacen vías nuevas de cobro sin pasar por la protección', () => {
  it('solo pedidos.ts guarda pedidos de clientes y solo ahí se crea el cobro de un pedido', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const dir = fileURLToPath(new URL('.', import.meta.url).href);
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = `${d}${e.name}`;
        if (e.isDirectory()) {
          if (e.name !== 'pruebas') recorrer(`${p}/`);
        } else if (e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')) archivos.push(p);
      }
    };
    recorrer(dir);
    const quien = (re: RegExp) =>
      archivos
        .filter((f) => re.test(readFileSync(f, 'utf8')))
        .map((f) => f.slice(dir.length))
        .sort();
    // Guardan un pedido de comida: la ruta real y el diagnóstico del sitio de pruebas (doble cerrojo:
    // solo staging y con secreto; en divoox.com responde «No encontrado»).
    expect(quien(/INSERT INTO pedidos\s*\(/)).toEqual(['rutas/diagnostico.ts', 'rutas/pedidos.ts']);
    // Cada cobro NUEVO de un pedido de comida con tarjeta se crea con la llave `pedido-<id>`.
    expect(quien(/`pedido-\$\{id\}`/)).toContain('rutas/pedidos.ts');
    // La protección está en el servidor del pedido y en el listado.
    expect(readFileSync(`${dir}rutas/pedidos.ts`, 'utf8')).toMatch(
      /esComercioDeRevision\([^)]*\)[\s\S]{0,200}MENSAJE_SOLO_REVISION/,
    );
  });
});
