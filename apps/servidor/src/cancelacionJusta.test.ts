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
    return { id, vista, r: (await c.json()) as { cargo: number; pagadaConSaldo?: boolean } };
  }
  const ganado = async () =>
    (
      await m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ? AND referencia LIKE 'deuda-viaje:%'",
      )
        .bind(cond.id)
        .first<{ s: number }>()
    )?.s;
  const cargarSaldo = (monto: number, idem: string) =>
    m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/${cliente.id}/cargas`,
      { monto, motivo: 'prepago', comprobante: 'REF-123', idempotencia: idem },
      admin.token,
    );
  return { m, admin, cliente, cond, pedir, aceptadoYCancelado, ganado, cargarSaldo };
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

  it('el cliente ve el cargo ANTES de cancelar: lo recorrido y cuánto', async () => {
    const e = await escenario();
    const { vista, r } = await e.aceptadoYCancelado({ avanza: true });
    expect(vista).toMatchObject({ cargo: 150, motivo: 'recorrido', km: 1.5 });
    expect(r.cargo).toBe(150);
  });

  it('con Saldo Divoox se descuenta al instante y el conductor lo recibe entero al momento', async () => {
    const e = await escenario();
    expect((await e.cargarSaldo(1_000, 'carga-prepago-1')).estado).toBe(201);
    const { id, r } = await e.aceptadoYCancelado({ avanza: true });
    expect(r).toMatchObject({ cargo: 150, pagadaConSaldo: true });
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

  it('sin saldo: «Por cobrar» para el conductor, el cliente no pide otro viaje hasta pagar, y al recargar se le paga', async () => {
    const e = await escenario();
    const { r } = await e.aceptadoYCancelado({ avanza: true });
    expect(r).toMatchObject({ cargo: 150, pagadaConSaldo: false });
    expect(await e.ganado()).toBe(0);
    const lista = await e.m.llamar(
      'GET',
      '/datos/conductor/cancelaciones',
      undefined,
      e.cond.token,
    );
    expect(lista.datos).toMatchObject({
      porCobrar: 150,
      cancelaciones: [{ motivo: 'cancelacion', monto: 150, cobrada: false }],
    });
    // Divoox no adelanta nada: el siguiente viaje se frena con el monto y por qué.
    const frenado = await e.pedir();
    expect(frenado.estado).toBe(409);
    expect(frenado.datos.error).toBe(
      'You have $1.50 pending for a cancellation. Pay it to request your next ride.',
    );
    // Al recargar, se paga solo y el conductor lo recibe.
    expect((await e.cargarSaldo(1_000, 'carga-prepago-2')).estado).toBe(201);
    expect(await e.ganado()).toBe(150);
    const luego = await e.m.llamar(
      'GET',
      '/datos/conductor/cancelaciones',
      undefined,
      e.cond.token,
    );
    expect(luego.datos).toMatchObject({ porCobrar: 0, cancelaciones: [{ cobrada: true }] });
    expect((await e.pedir()).estado).toBe(201);
  });

  it('sin saldo, puede aceptar pagarla en el viaje siguiente (la cobra ese conductor y va al afectado)', async () => {
    const e = await escenario();
    await e.aceptadoYCancelado({ avanza: true });
    expect((await e.pedir({ aceptaDeuda: true })).estado).toBe(201);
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
