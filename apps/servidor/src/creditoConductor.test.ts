import { describe, expect, it } from 'vitest';
import { TEXTO_LIMITE_CREDITO } from './creditoConductor';
import { reservarComisionViaje } from './finanzas/conductor';
import { ORIGEN_CCS, abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): si al conductor no le alcanza el saldo para la COMISIÓN
 * de una carrera, Divoox se la financia hasta el límite de su ciudad (de fábrica 10 USD). Orden de
 * cobro: su saldo, después sus ganancias en la app (solas, sin preguntar) y después el crédito. Al
 * llegar al límite no toma más carreras hasta bajar la deuda. Nunca para quien tiene un retiro
 * pendiente o una señal grave de fraude (C-CREDITO-SOLO-GRAVES: los avisos normales no lo apagan).
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;

const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };

/** Un viaje en Caracas cuyo precio (y su comisión) se fija antes de pedirlo. */
async function viajeDe(e: E, total: number) {
  const cot = await e.m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN_CCS, destino: DESTINO },
    e.cliente.token,
  );
  expect(cot.estado).toBe(201);
  const id = cot.datos.cotizacion.id as string;
  await e.m.DB.prepare('UPDATE cotizaciones_viaje SET total = ? WHERE id = ?')
    .bind(total, id)
    .run();
  const v = await e.m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: id, metodoPago: 'efectivo' },
    e.cliente.token,
  );
  expect(v.estado).toBe(201);
  return v.datos.viaje.id as string;
}

const saldoDe = async (e: E, id: string) =>
  Number(
    (
      await e.m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
      )
        .bind(id)
        .first<{ s: number }>()
    )?.s ?? 0,
  );

const apartadoDe = async (e: E, conductor: string, viaje: string) =>
  Number(
    (
      await e.m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'reservado' AND referencia LIKE ?",
      )
        .bind(conductor, `%${viaje}%`)
        .first<{ s: number }>()
    )?.s ?? 0,
  );

describe('C-CREDITO-CONDUCTOR · Divoox financia la comisión hasta el límite de la ciudad', () => {
  it('con 3 USD y una comisión mayor, sin ganancias: la toma y queda en negativo; pasado el límite, no', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    // Una carrera de 40 USD: su comisión pasa de los 3 USD del saldo.
    const v1 = await viajeDe(e, 4_000);
    const r1 = await c.paso(v1, 'aceptar');
    expect(r1.estado).toBe(200);
    const comision = await apartadoDe(e, c.rep.id, v1);
    expect(comision).toBeGreaterThan(300);
    expect(comision).toBeLessThan(300 + 1_000);
    expect(await saldoDe(e, c.rep.id)).toBe(300 - comision); // en negativo, dentro del límite
    // Lo que ve en Driver: lo que debe y su límite.
    const sp = await c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(sp.datos.credito).toMatchObject({ limite: 1_000, debe: comision - 300 });
  });

  it('una carrera cuya comisión pasaría el límite no se ofrece ni se toma, con un aviso claro y sin mover el saldo', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    const v = await viajeDe(e, 20_000);
    const r = await c.paso(v, 'aceptar');
    expect(r.estado).toBe(409);
    expect(await saldoDe(e, c.rep.id)).toBe(300);
    // Si igual llega a aceptarla, el «no» dice que llegó al límite y qué hacer.
    const zona = await e.m.DB.prepare(
      'SELECT z.id, z.pais, z.moneda FROM repartidores d JOIN zonas z ON z.id = d.zona_id WHERE d.usuario_id = ?',
    )
      .bind(c.rep.id)
      .first<{ id: string; pais: string; moneda: string }>();
    const reserva = await reservarComisionViaje(e.m.DB, {
      servicio: 'ride',
      pais: zona!.pais,
      ciudad: zona!.id,
      moneda: zona!.moneda,
      operacionId: v,
      conductorId: c.rep.id,
      valor: 20_000,
    });
    expect(reserva).toMatchObject({ ok: false, credito: 1_000 });
    expect(TEXTO_LIMITE_CREDITO.viaje).toMatch(/límite/);
    expect(await saldoDe(e, c.rep.id)).toBe(300);
  });

  it('no aplica a quien tiene alertas de fraude: sin saldo, no toma la carrera', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    await e.m.DB.prepare(
      "INSERT INTO alertas_regalo (id, tipo, conductor_id, detalle) VALUES (?, 'misma_pareja', ?, 'prueba')",
    )
      .bind(crypto.randomUUID(), c.rep.id)
      .run();
    const v = await viajeDe(e, 4_000);
    expect((await c.paso(v, 'aceptar')).estado).toBe(409);
    expect(await saldoDe(e, c.rep.id)).toBe(300);
    const sp = await c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(sp.datos.credito).toMatchObject({ limite: 0 });
  });

  it('el límite de la ciudad se cambia en el panel (0 apaga el crédito)', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    const zona = (
      await e.m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(c.rep.id)
        .first<{ zona_id: string }>()
    )?.zona_id as string;
    const lee = await e.m.llamar(
      'GET',
      '/datos/admin/credito-conductores',
      undefined,
      e.admin.token,
    );
    expect(lee.estado).toBe(200);
    expect(
      (
        await e.m.llamar(
          'PUT',
          `/datos/admin/credito-conductores/${zona}`,
          { limite: 0 },
          e.admin.token,
        )
      ).estado,
    ).toBe(200);
    const v = await viajeDe(e, 4_000);
    expect((await c.paso(v, 'aceptar')).estado).toBe(409);
  });

  it('orden de cobro: primero el saldo, después sus ganancias solas y recién después el crédito; «Pagar con mis ganancias» salda la deuda', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    // 50 centavos de ganancias en la app (lo que pagó un pasajero con su Saldo Divoox).
    const ganar = async (monto: number) => {
      const op = `op-ganancia-${crypto.randomUUID()}`;
      await e.m.DB.batch([
        e.m.DB.prepare(
          `INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, conductor_id, monto, apartado, moneda, pais, estado)
           VALUES (?, ?, ?, ?, ?, 'USD', 'VE', 'cobrado')`,
        ).bind(op, e.cliente.id, c.rep.id, monto, monto),
        e.m.DB.prepare(
          "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, ?, 'regalo', ?)",
        ).bind(crypto.randomUUID(), c.rep.id, monto, `saldo-divoox:${op}`),
      ]);
    };
    await ganar(50);
    const v1 = await viajeDe(e, 4_000);
    expect((await c.paso(v1, 'aceptar')).estado).toBe(200);
    const comision = await apartadoDe(e, c.rep.id, v1);
    expect(comision).toBeGreaterThan(300);
    // Las ganancias cubrieron lo que pudieron; solo lo que no alcanzó quedó a crédito.
    const usadas = Math.min(50, comision - 300);
    expect(await saldoDe(e, c.rep.id)).toBe(300 + usadas - comision);
    const sp = await c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(sp.datos.regalosPorCobrar).toBe(50 - usadas);
    const debe = comision - 300 - usadas;
    expect(sp.datos.credito.debe).toBe(debe);
    expect(debe).toBeGreaterThan(0);
    {
      // Le entran ganancias nuevas: con un toque pagan la deuda (nunca de más).
      await ganar(5_000);
      const pago = await c.yo('POST', '/datos/repartidor/credito/pagar');
      expect(pago.estado).toBe(200);
      expect(pago.datos.pagado).toBe(debe);
      expect(await saldoDe(e, c.rep.id)).toBe(0);
    }
    expect((await c.yo('POST', '/datos/repartidor/credito/pagar')).estado).toBe(409);
  });

  it('el equipo ve quién debe y cuánto, y el límite de cada ciudad', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 300);
    const v = await viajeDe(e, 4_000);
    expect((await c.paso(v, 'aceptar')).estado).toBe(200);
    const r = await e.m.llamar('GET', '/datos/admin/credito-conductores', undefined, e.admin.token);
    expect(r.estado).toBe(200);
    const yo = r.datos.deudores.find((d: { conductorId: string }) => d.conductorId === c.rep.id);
    expect(yo).toMatchObject({ limite: 1_000 });
    expect(yo.debe).toBe(-(await saldoDe(e, c.rep.id)));
    expect(r.datos.ciudades.some((x: { limite: number; deFabrica: boolean }) => x.deFabrica)).toBe(
      true,
    );
  });

  it('una cuenta que nunca tuvo saldo no arranca a crédito', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBe(201);
    const c = await conductorListoVe(e, 0);
    const v = await viajeDe(e, 4_000);
    expect((await c.paso(v, 'aceptar')).estado).toBe(409);
    const sp = await c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(sp.datos.credito).toMatchObject({ limite: 0 });
  });
});
