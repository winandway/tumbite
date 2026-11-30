import { afterEach, describe, expect, it, vi } from 'vitest';
import { MENSAJE_SIN_REPARTIDOR } from './disponibilidadEntrega';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { abrirComida, restauranteVe } from './pruebas/comidaVe';
import { CASA } from './pruebas/pagoComidaVe';

/**
 * C-ENTREGA-CON-REPARTIDOR (30 nov 2026, alcance decidido por Gerencia) — Venezuela. A domicilio, en
 * una zona con operación comercial (activa, de un país de `config.exigir_repartidor_paises`, por
 * defecto «VE», y que no es de pruebas), el pedido solo se crea si hay un repartidor conectado, sin
 * pausa y con ubicación de los últimos diez minutos en la zona. Es una regla por zona, igual para todas
 * las cuentas. Estados Unidos (Novi, Miami) y las zonas de pruebas siguen como estaban.
 */
async function escenario(extra: Record<string, unknown> = {}) {
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify({ id: 'x', status: 'succeeded' }), { status: 200 }),
  );
  const m = mundo(
    { STRIPE_SECRET_KEY: 'sk_test_x', EXIGIR_REPARTIDOR_AL_PEDIR: '1', ...extra },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  return { m, admin, cliente };
}
type E = Awaited<ReturnType<typeof escenario>>;

async function comidaVe(e: E) {
  expect((await abrirComida(e)).estado).toBe(201);
  const r = await restauranteVe(e);
  const pedido = (extra: Record<string, unknown> = {}) =>
    e.m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: r.rid,
        lineas: [{ platoId: r.platoId, cantidad: 2 }],
        propinaCentavos: 0,
        direccion: 'Calle de ejemplo 1',
        ...CASA,
        metodoPago: 'efectivo',
        ...extra,
      },
      e.cliente.token,
    );
  const contar = async () =>
    Number(
      (
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id = ?')
          .bind(r.rid)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  return { r, pedido, contar };
}

async function repartidorEn(e: E, zona: string, pausado: number, hace: string) {
  const rep = await e.m.cuenta('repartidor', 'Repartidor Prueba');
  await e.m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, conectado, pausado, lat, lng, ubicacion_en, zona_id)
     VALUES (?1, 1, ?2, 8.6225, -71.651, datetime('now', ?3), ?4)
     ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, pausado = ?2, ubicacion_en = datetime('now', ?3), zona_id = ?4`,
  )
    .bind(rep.id, pausado, hace, zona)
    .run();
  return rep;
}

describe('C-ENTREGA-CON-REPARTIDOR · zona con operación comercial (Venezuela)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a domicilio sin repartidor: 409 con el aviso y ningún pedido; recoger en el local sí', async () => {
    const e = await escenario();
    const { pedido, contar } = await comidaVe(e);
    const sin = await pedido();
    expect(sin.estado, JSON.stringify(sin.datos)).toBe(409);
    expect(sin.datos.campo).toBe('entrega');
    expect(MENSAJE_SIN_REPARTIDOR).toContain('elige recoger en el local');
    expect(await contar()).toBe(0);
    const recoger = await pedido({ entrega: 'recoger' });
    expect(recoger.estado, JSON.stringify(recoger.datos)).toBe(201);
  });

  it('con un repartidor conectado y con ubicación reciente, sí; pausado o con ubicación vieja, no', async () => {
    const e = await escenario();
    const { r, pedido } = await comidaVe(e);
    const zona = String(
      (
        await e.m.DB.prepare('SELECT zona_id FROM restaurantes WHERE id = ?')
          .bind(r.rid)
          .first<{ zona_id: string }>()
      )?.zona_id,
    );
    const rep = await repartidorEn(e, zona, 1, '-1 minutes');
    expect((await pedido()).estado).toBe(409);
    await repartidorEn(e, zona, 0, '-30 minutes').then(() =>
      e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
        .bind(rep.id)
        .run(),
    );
    expect((await pedido()).estado).toBe(409);
    await repartidorEn(e, zona, 0, '-1 minutes');
    const con = await pedido();
    expect(con.estado, JSON.stringify(con.datos)).toBe(201);
  });

  it('una zona interna de pruebas o fuera de la lista de países no cambia: se pide como antes', async () => {
    const e = await escenario();
    const { r, pedido } = await comidaVe(e);
    // La lista de países sin Venezuela: la regla no rige.
    await e.m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('exigir_repartidor_paises', 'CO')",
    ).run();
    expect((await pedido()).estado).toBe(201);
    // Venezuela otra vez en la lista, pero la zona es de pruebas (como Novi o la de revisión).
    await e.m.DB.prepare("DELETE FROM config WHERE clave = 'exigir_repartidor_paises'").run();
    await e.m.DB.prepare(
      "UPDATE zonas SET nombre = nombre || ' (pruebas)' WHERE id = (SELECT zona_id FROM restaurantes WHERE id = ?)",
    )
      .bind(r.rid)
      .run();
    expect((await pedido()).estado).toBe(201);
  });

  it('el interruptor de emergencia la apaga', async () => {
    const e = await escenario({ EXIGIR_REPARTIDOR_AL_PEDIR: '0' });
    const { pedido } = await comidaVe(e);
    expect((await pedido()).estado).toBe(201);
  });

  it('Estados Unidos sigue igual: en Miami se pide a domicilio sin repartidor conectado', async () => {
    const e = await escenario();
    const dueno = await e.m.cuenta('restaurante');
    const rest = await e.m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const rid = rest.datos.restaurante.id as string;
    await e.m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      e.admin.token,
    );
    const plato = await e.m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Pizza', precioCentavos: 1400 },
      dueno.token,
    );
    await e.m.abrir(dueno.token);
    const p = await e.m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: rid,
        lineas: [{ platoId: plato.datos.plato.id, cantidad: 1 }],
        propinaCentavos: 0,
        direccion: '200 Calle Prueba, Miami',
        lat: 25.78,
        lng: -80.2,
      },
      e.cliente.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).not.toBe(409);
  });
});
