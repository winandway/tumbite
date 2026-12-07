import { describe, expect, it } from 'vitest';
import { avanzarConductor, mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard: «si el cliente cancela, se le cobra al cliente como saldo
 * deudor y se le suma directamente al mototaxista… no tenemos plata para quemarla») — todos los países.
 * Gratis si el conductor no avanzó; con avance, lo recorrido con su mínimo. Con Saldo Divoox, el
 * conductor lo recibe AL INSTANTE; sin saldo, queda «Por cobrar» y el cliente no pide otro viaje
 * hasta pagarlo. Divoox nunca pone dinero propio.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino' };
const TARIFA = {
  base: 150,
  porKm: 60,
  porMinuto: 12,
  minimo: 400,
  cancelacionGratisS: 120,
  cargoCancelacion: 150,
  cargoNoSePresento: 200,
};

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  const cond = await conductorDeMoto(m, ORIGEN);
  let k = 0;
  async function pedir(extra: object = {}) {
    const c = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    return m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: c.id, metodoPago: 'efectivo', ...extra },
      cliente.token,
    );
  }
  async function aceptadoYCancelado(p: { avanza: boolean }) {
    const r = await pedir();
    const id = r.datos.viaje.id as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    await m.DB.prepare(
      "UPDATE viajes SET asignado_en = datetime('now', '-200 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    if (p.avanza) await avanzarConductor(m.DB, id, { kmAlAceptar: 2, kmAhora: 0.5 });
    const vista = (await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token)).datos
      .viaje.cancelacion;
    const c = await m.crudo(`/datos/viajes/${id}/cancelar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cliente.token}`,
        'content-type': 'application/json',
        'idempotency-key': `cancelar-${++k}-justa`,
      },
      body: '{}',
    });
    // El conductor vuelve al punto para el siguiente.
    await m.DB.prepare('UPDATE repartidores SET lat = ?, lng = ? WHERE usuario_id = ?')
      .bind(ORIGEN.lat, ORIGEN.lng, cond.id)
      .run();
    return {
      id,
      vista,
      r: (await c.json()) as {
        cargo: number;
        pagadaConSaldo?: boolean;
        strikes?: number;
        avisoStrikes?: boolean;
      },
    };
  }
  // C-CANCELACION-JUSTA (ajuste de Richard): lo acreditado al conductor en su saldo para trabajar.
  const ganado = async () =>
    (
      await m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago' AND concepto = 'regalo_cancelacion'",
      )
        .bind(cond.id)
        .first<{ s: number }>()
    )?.s;
  async function viajeCompleto() {
    const r = await pedir();
    const id = r.datos.viaje.id as string;
    expect(await cond.paso(id, 'aceptar')).toBe(200);
    expect(await cond.paso(id, 'llegue')).toBe(200);
    const pin = (await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token)).datos
      .viaje.pin;
    expect(await cond.paso(id, 'iniciar', { pin })).toBe(200);
    await m.DB.prepare('UPDATE repartidores SET lat = ?, lng = ? WHERE usuario_id = ?')
      .bind(DESTINO.lat, DESTINO.lng, cond.id)
      .run();
    expect(await cond.paso(id, 'terminar')).toBe(200);
    await m.DB.prepare('UPDATE repartidores SET lat = ?, lng = ? WHERE usuario_id = ?')
      .bind(ORIGEN.lat, ORIGEN.lng, cond.id)
      .run();
    return id;
  }
  const cargarSaldo = (monto: number, idem: string) =>
    m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/${cliente.id}/cargas`,
      { monto, motivo: 'prepago', comprobante: 'REF-123', idempotencia: idem },
      admin.token,
    );
  return { m, admin, cliente, cond, pedir, aceptadoYCancelado, ganado, cargarSaldo, viajeCompleto };
}

describe('C-CANCELACION-JUSTA', () => {
  it('si el conductor no avanzó, cancelar es gratis (aunque pasaron los 2 minutos)', async () => {
    const e = await escenario();
    const { vista, r } = await e.aceptadoYCancelado({ avanza: false });
    expect(vista).toMatchObject({ cargo: 0, motivo: 'sin_avance' });
    expect(r.cargo).toBe(0);
    expect(await e.m.DB.prepare('SELECT COUNT(*) AS n FROM deudas_pasajero').first()).toEqual({
      n: 0,
    });
  });

  it('C-CANCELACION-TIEMPO-Y-DISTANCIA: el conductor ve en el aviso y en la pantalla roja cuánto se le pagó', async () => {
    const e = await escenario();
    const { id } = await e.aceptadoYCancelado({ avanza: true });
    const actual = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/actual',
      undefined,
      e.cond.token,
    );
    expect(actual.datos.perdido).toMatchObject({
      id,
      motivo: 'cliente_cancelo',
      pago: { monto: 150, moneda: 'USD' },
      // C-AVISO-CANCELADA-CLARO: los datos para que reconozca la carrera.
      recogida: 'Punto de recogida',
    });
    expect(typeof actual.datos.perdido.minutos).toBe('number');
    // UN solo aviso, con el monto: ni «no vayas» a quien ya iba en camino ni otro aviso aparte.
    const { results } = await e.m.DB.prepare(
      'SELECT titulo_es, cuerpo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? ORDER BY id',
    )
      .bind(e.cond.id)
      .all<{ titulo_es: string; cuerpo_es: string; titulo_en: string }>();
    const delViaje = results.filter((a) =>
      /cancel|carrera|acreditamos|credited/i.test(a.titulo_es + a.titulo_en),
    );
    expect(delViaje).toHaveLength(1);
    expect(delViaje[0]?.titulo_es).toBe('El pasajero canceló: te pagamos $1.50');
    expect(delViaje[0]?.titulo_en).toBe('The rider canceled: you get $1.50');
    expect(delViaje[0]?.cuerpo_es).toContain('Ya está en tu saldo para trabajar');
  });

  it('sin cargo (no avanzó), el aviso sigue diciendo «no vayas» y no habla de pago', async () => {
    const e = await escenario();
    await e.aceptadoYCancelado({ avanza: false });
    const actual = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/actual',
      undefined,
      e.cond.token,
    );
    expect(actual.datos.perdido).toMatchObject({ motivo: 'cliente_cancelo', pago: null });
    const a = await e.m.DB.prepare(
      'SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY id DESC LIMIT 1',
    )
      .bind(e.cond.id)
      .first<{ titulo_es: string }>();
    expect(a?.titulo_es).toBe('Esta carrera ya no es tuya, no vayas');
  });

  it('el cliente ve el cargo ANTES de cancelar: lo recorrido y cuánto', async () => {
    const e = await escenario();
    const { vista, r } = await e.aceptadoYCancelado({ avanza: true });
    expect(vista).toMatchObject({ cargo: 150, motivo: 'recorrido', km: 1.5 });
    expect(r.cargo).toBe(150);
  });

  it('con Saldo Divoox: el cliente paga al instante y el conductor lo recibe en su saldo para trabajar', async () => {
    const e = await escenario();
    expect((await e.cargarSaldo(1_000, 'carga-prepago-1')).estado).toBe(201);
    const { id, r } = await e.aceptadoYCancelado({ avanza: true });
    expect(r).toMatchObject({ cargo: 150, pagadaConSaldo: true, strikes: 1 });
    expect(await e.ganado()).toBe(150);
    expect(
      await e.m.DB.prepare('SELECT estado, cobrada_en FROM deudas_pasajero WHERE operacion_id = ?')
        .bind(id)
        .first(),
    ).toEqual({ estado: 'cobrada', cobrada_en: 'saldo' });
    const saldo = await e.m.llamar(
      'GET',
      '/datos/cuentas/yo/saldo-divoox',
      undefined,
      e.cliente.token,
    );
    expect(saldo.datos.disponible).toBe(850);
  });

  it('SIN saldo: el conductor cobra IGUAL al instante (saldo para trabajar) y el cliente NO se bloquea', async () => {
    const e = await escenario();
    const { r } = await e.aceptadoYCancelado({ avanza: true });
    expect(r).toMatchObject({ cargo: 150, pagadaConSaldo: false, strikes: 1, avisoStrikes: false });
    expect(await e.ganado()).toBe(150);
    const lista = await e.m.llamar(
      'GET',
      '/datos/conductor/cancelaciones',
      undefined,
      e.cond.token,
    );
    expect(lista.datos).toMatchObject({
      acreditado: 150,
      cancelaciones: [{ motivo: 'cancelacion', monto: 150 }],
    });
    // Divoox no lo bloquea: puede seguir pidiendo; la deuda se suma a su próximo viaje.
    expect((await e.pedir()).estado).toBe(201);
    // Nunca se le acredita dos veces al conductor.
    expect(await e.ganado()).toBe(150);
  });

  it('al recargar, la deuda se cobra sola y vuelve a Divoox (el conductor ya la tenía)', async () => {
    const e = await escenario();
    await e.aceptadoYCancelado({ avanza: true });
    expect((await e.cargarSaldo(1_000, 'carga-prepago-2')).estado).toBe(201);
    expect(
      await e.m.DB.prepare(
        "SELECT estado FROM deudas_pasajero WHERE motivo = 'cancelacion'",
      ).first(),
    ).toEqual({ estado: 'cobrada' });
    expect(await e.ganado()).toBe(150);
    const saldo = await e.m.llamar(
      'GET',
      '/datos/cuentas/yo/saldo-divoox',
      undefined,
      e.cliente.token,
    );
    expect(saldo.datos.disponible).toBe(850);
  });

  it('cada cancelación cobrable es un strike: al tercero se le pide con amabilidad que pague', async () => {
    const e = await escenario();
    const uno = await e.aceptadoYCancelado({ avanza: true });
    const dos = await e.aceptadoYCancelado({ avanza: true });
    const tres = await e.aceptadoYCancelado({ avanza: true });
    expect([uno.r, dos.r, tres.r].map((x) => (x as { strikes?: number }).strikes)).toEqual([
      1, 2, 3,
    ]);
    expect((tres.r as { avisoStrikes?: boolean }).avisoStrikes).toBe(true);
  });

  it('la suspensión existe APAGADA; encendida desde el panel, frena al llegar a sus strikes', async () => {
    const e = await escenario();
    await e.aceptadoYCancelado({ avanza: true });
    await e.aceptadoYCancelado({ avanza: true });
    const t = await e.m.llamar('GET', '/datos/admin/cancelaciones-viaje', undefined, e.admin.token);
    expect(t.datos.reglas.suspension.activa).toBe(false);
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/cancelaciones-viaje/reglas',
      {
        strikesParaAviso: 3,
        borrarTrasViajes: 10,
        suspension: { activa: true, strikes: 2, dias: 7 },
      },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const frenado = await e.pedir();
    expect(frenado.estado).toBe(409);
    expect(frenado.datos.error).toMatch(/can’t request rides until/);
  });

  it('los strikes se borran solos tras N viajes completados sin cancelar', async () => {
    const e = await escenario();
    await e.aceptadoYCancelado({ avanza: true });
    const reglas = (activa: boolean) =>
      e.m.llamar(
        'PUT',
        '/datos/admin/cancelaciones-viaje/reglas',
        { strikesParaAviso: 3, borrarTrasViajes: 1, suspension: { activa, strikes: 1, dias: 15 } },
        e.admin.token,
      );
    await reglas(true);
    expect((await e.pedir()).estado).toBe(409);
    // Con la suspensión apagada hace un viaje completo; con eso su strike se borra.
    await reglas(false);
    await e.viajeCompleto();
    await reglas(true);
    expect((await e.pedir()).estado).toBe(201);
  });

  it('el tablero del panel: cuántas, cuánto se acreditó, cuánto se cobró y quién tiene más strikes', async () => {
    const e = await escenario();
    expect((await e.cargarSaldo(1_000, 'carga-prepago-3')).estado).toBe(201);
    await e.aceptadoYCancelado({ avanza: true });
    const t = await e.m.llamar('GET', '/datos/admin/cancelaciones-viaje', undefined, e.admin.token);
    expect(t.datos.porMoneda).toEqual([
      expect.objectContaining({
        moneda: 'USD',
        cuantas: 1,
        acreditado: 150,
        cobrado: 150,
        pendiente: 0,
      }),
    ]);
    expect(t.datos.masStrikes[0]).toMatchObject({ id: e.cliente.id, strikes: 1 });
  });

  it('«no se presentó» solo después de 5 minutos de espera', async () => {
    const e = await escenario();
    const r = await e.pedir();
    const id = r.datos.viaje.id as string;
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    expect(await e.cond.paso(id, 'llegue')).toBe(200);
    await e.m.DB.prepare(
      "UPDATE viajes SET llego_en = datetime('now', '-200 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await e.cond.paso(id, 'no-se-presento')).toBe(409);
    await e.m.DB.prepare(
      "UPDATE viajes SET llego_en = datetime('now', '-301 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await e.cond.paso(id, 'no-se-presento')).toBe(200);
    expect(
      await e.m.DB.prepare('SELECT motivo, monto FROM deudas_pasajero WHERE operacion_id = ?')
        .bind(id)
        .first(),
    ).toMatchObject({ motivo: 'no_se_presento', monto: 200 });
  });
});
