import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { MENSAJE_SOLO_REVISION, SQL_MARCAR_DEMO } from './revisionAislada';
import { MENSAJE_SIN_REPARTIDOR } from './disponibilidadEntrega';

/**
 * C-REVISION-AISLADA, C-COMERCIO-DEMO y C-ENTREGA-CON-REPARTIDOR (30 nov 2026, tarea del experto en
 * Apple): ningún cliente real le compra a un comercio de demostración, y nada a domicilio se autoriza
 * sin un repartidor disponible. En cada bloqueo se comprueba que NO hubo llamada a Stripe. Todos los
 * países.
 */
function stripeFalso() {
  const llamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    llamadas.push(String(url));
    return new Response(JSON.stringify({ id: 'pi_test_1', client_secret: 'pi_test_1_secret_x' }), {
      status: 200,
    });
  });
  return llamadas;
}
const aStripe = (llamadas: string[]) => llamadas.filter((u) => u.includes('stripe.com'));

async function escenario(extra: Record<string, unknown> = {}) {
  const m = mundo({
    STRIPE_SECRET_KEY: 'sk_test_x',
    STRIPE_PUBLISHABLE_KEY: 'pk_test_x',
    ...extra,
  });
  const admin = await m.cuenta('admin');
  const normal = await m.cuenta('cliente');
  const nueva = await m.cuenta('cliente');
  const revisor = await m.cuenta('cliente');
  await m.confirmarCorreo(revisor.id);
  await m.DB.prepare(
    "INSERT INTO revisores (correo, rol) SELECT correo, 'cliente' FROM usuarios WHERE id = ?",
  )
    .bind(revisor.id)
    .run();
  const equipo = await m.cuenta('cliente');
  await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(equipo.id).run();
  async function comercio(nombre: string) {
    const dueno = await m.cuenta('restaurante');
    const r = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre },
      dueno.token,
    );
    const rid = r.datos.restaurante.id as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    const p = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Pizza', precioCentavos: 1400 },
      dueno.token,
    );
    await m.abrir(dueno.token);
    const pedido = {
      restauranteId: rid,
      lineas: [{ platoId: p.datos.plato.id, cantidad: 1 }],
      propinaCentavos: 0,
      direccion: '200 Calle Prueba, Miami',
      lat: 25.78,
      lng: -80.2,
    };
    return { rid, dueno, pedido };
  }
  const demo = await comercio('Divoox Review Kitchen');
  await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 1 WHERE id = ?')
    .bind(demo.rid)
    .run();
  const real = await comercio('Restaurante Comercial');
  return { m, admin, normal, nueva, revisor, equipo, demo, real };
}

const LISTA = '/datos/restaurantes?lat=25.77&lng=-80.19';
const ids = (r: { datos: { restaurantes: { id: string }[] } }) =>
  r.datos.restaurantes.map((x) => x.id);

describe('C-COMERCIO-DEMO · los comercios de demostración no se venden', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('catálogo: no sale sin cuenta, ni para una cuenta normal o nueva; sí para revisión y prueba', async () => {
    const { m, normal, nueva, revisor, equipo, demo, real } = await escenario();
    for (const token of [undefined, normal.token, nueva.token]) {
      const r = await m.llamar('GET', LISTA, undefined, token);
      expect(ids(r)).not.toContain(demo.rid);
      expect(ids(r)).toContain(real.rid);
    }
    for (const token of [revisor.token, equipo.token])
      expect(ids(await m.llamar('GET', LISTA, undefined, token))).toContain(demo.rid);
  });

  it('ficha por enlace directo o guardada: 404 para el público, y nunca se guarda en el borde', async () => {
    const { m, normal, revisor, demo } = await escenario();
    expect((await m.llamar('GET', `/datos/restaurantes/${demo.rid}`)).estado).toBe(404);
    expect(
      (await m.llamar('GET', `/datos/restaurantes/${demo.rid}`, undefined, normal.token)).estado,
    ).toBe(404);
    expect(
      (await m.llamar('GET', `/datos/restaurantes/${demo.rid}/franjas`, undefined, normal.token))
        .estado,
    ).toBe(404);
    const suya = await m.crudo(`/datos/restaurantes/${demo.rid}`, {
      headers: { authorization: `Bearer ${revisor.token}` },
    });
    expect(suya.status).toBe(200);
    expect(suya.headers.get('cache-control')).toBe('private, no-store');
  });

  it('compra directa o carrito viejo: 409 antes de Stripe para cuenta normal y nueva', async () => {
    const llamadas = stripeFalso();
    const { m, normal, nueva, demo } = await escenario({ EXIGIR_REPARTIDOR_AL_PEDIR: '0' });
    for (const token of [normal.token, nueva.token]) {
      const r = await m.llamar('POST', '/datos/pedidos', demo.pedido, token);
      expect(r.estado).toBe(409);
      expect(r.datos.error).toContain('only for app store review');
    }
    expect(MENSAJE_SOLO_REVISION).toContain('solo para la revisión');
    expect(aStripe(llamadas)).toEqual([]);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ?')
      .bind(demo.rid)
      .first<{ n: number }>();
    expect(filas?.n).toBe(0);
  });

  it('«Repetir pedido» de un pedido viejo a la cocina de demostración: 404', async () => {
    stripeFalso();
    const { m, normal, demo } = await escenario();
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
       VALUES ('viejo', ?, ?, 'entregado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'inicial', 'x')`,
    )
      .bind(normal.id, demo.rid)
      .run();
    expect(
      (await m.llamar('GET', '/datos/pedidos/viejo/repetir', undefined, normal.token)).estado,
    ).toBe(404);
  });

  it('la cuenta de revisión sí llega al pago de la cocina de demostración', async () => {
    const llamadas = stripeFalso();
    const { m, revisor, demo } = await escenario({ EXIGIR_REPARTIDOR_AL_PEDIR: '0' });
    const r = await m.llamar('POST', '/datos/pedidos', demo.pedido, revisor.token);
    expect(r.estado).toBe(201);
    expect(aStripe(llamadas).length).toBeGreaterThan(0);
  });

  it('la marca de arranque pasa a demostración la de revisión y las de cuentas de prueba, no las comerciales', async () => {
    const { m, demo, real } = await escenario();
    const deEquipo = await m.cuenta('restaurante');
    await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre: 'Cocina del equipo' },
      deEquipo.token,
    );
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(deEquipo.id).run();
    await m.DB.prepare('UPDATE restaurantes SET demostracion = 0').run();
    await m.DB.prepare(SQL_MARCAR_DEMO).run();
    const marca = async (where: string, valor: string) =>
      (
        await m.DB.prepare(`SELECT demostracion AS d FROM restaurantes WHERE ${where} = ?`)
          .bind(valor)
          .first<{ d: number }>()
      )?.d;
    expect(await marca('id', demo.rid)).toBe(1);
    expect(await marca('dueno_id', deEquipo.id)).toBe(1);
    expect(await marca('id', real.rid)).toBe(0);
  });
});

describe('C-ENTREGA-CON-REPARTIDOR · a domicilio solo con quien lo lleve', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin repartidor: 409 antes de Stripe; recoger en el local sí se puede', async () => {
    const llamadas = stripeFalso();
    const { m, normal, real } = await escenario({ EXIGIR_REPARTIDOR_AL_PEDIR: '1' });
    const domicilio = await m.llamar('POST', '/datos/pedidos', real.pedido, normal.token);
    expect(domicilio.estado).toBe(409);
    expect(domicilio.datos.error).toContain('No drivers are available');
    expect(MENSAJE_SIN_REPARTIDOR).toContain('recoger en el local');
    expect(aStripe(llamadas)).toEqual([]);
    const recoger = await m.llamar(
      'POST',
      '/datos/pedidos',
      { ...real.pedido, entrega: 'recoger' },
      normal.token,
    );
    expect(recoger.estado).toBe(201);
  });

  it('con un repartidor conectado, sin pausa y con ubicación reciente, sí; pausado o viejo, no', async () => {
    stripeFalso();
    const { m, normal, real } = await escenario({ EXIGIR_REPARTIDOR_AL_PEDIR: '1' });
    const rep = await m.cuenta('repartidor');
    const poner = (conectado: number, pausado: number, hace: string) =>
      m.DB.prepare(
        `INSERT INTO repartidores (usuario_id, conectado, pausado, lat, lng, ubicacion_en, zona_id)
         VALUES (?1, ?2, ?3, 25.77, -80.19, datetime('now', ?4), 'US-FL-MIAMI')
         ON CONFLICT(usuario_id) DO UPDATE SET conectado = ?2, pausado = ?3, ubicacion_en = datetime('now', ?4), zona_id = 'US-FL-MIAMI'`,
      )
        .bind(rep.id, conectado, pausado, hace)
        .run();
    await poner(1, 1, '-1 minutes');
    expect((await m.llamar('POST', '/datos/pedidos', real.pedido, normal.token)).estado).toBe(409);
    await poner(1, 0, '-30 minutes');
    expect((await m.llamar('POST', '/datos/pedidos', real.pedido, normal.token)).estado).toBe(409);
    await poner(1, 0, '-1 minutes');
    expect((await m.llamar('POST', '/datos/pedidos', real.pedido, normal.token)).estado).toBe(201);
  });
});
