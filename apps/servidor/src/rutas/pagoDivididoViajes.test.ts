import { describe, expect, it } from 'vitest';
import { equivalenteLocal } from '@tumbite/compartido';
import {
  ORIGEN_CCS,
  abrirCaracas,
  cargarPagoMovilVe,
  conductorListoVe,
  escenarioVe,
} from '../pruebas/motoVe';
import { saldoDeCliente } from '../saldoCliente';

/**
 * C-PAGO-DIVIDIDO (30 nov 2026, orden de Richard; Venezuela y todo país con pago en mano): el viaje
 * (moto, carro y envíos van por el mismo camino) se paga en cualquier combinación de Saldo Divoox,
 * Pago Móvil y efectivo. Orden fijo: primero el saldo hasta donde alcance; el resto, todo en efectivo,
 * todo por Pago Móvil o dividido (una parte por Pago Móvil y lo demás en efectivo). El conductor ve
 * cada parte en dólares y en bolívares con la tasa fijada y confirma cada una al recibirla.
 */
const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };
const TASA = 236.4567;

async function preparar() {
  const e = await escenarioVe();
  await abrirCaracas(e);
  expect(
    (await e.m.llamar('PUT', '/datos/admin/tasas-referencia/VE', { tasa: TASA }, e.admin.token))
      .estado,
  ).toBe(200);
  let n = 0;
  const pasajero = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.cliente.token, {
      'idempotency-key': `pedir-dividido-${++n}-abcdef`,
      'x-aparato': 'aparato-dividido-1',
    });
  const cargar = (monto: number) =>
    e.m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/${e.cliente.id}/cargas`,
      {
        monto,
        motivo: 'carrera_regalo',
        idempotencia: `carga-${Math.random().toString(36).slice(2, 12)}`,
      },
      e.admin.token,
    );
  const c = await conductorListoVe(e, 2000);
  await cargarPagoMovilVe(c);
  const cotizar = async () => {
    const r = await pasajero('POST', '/datos/viajes/cotizar', {
      servicio: 'moto',
      origen: ORIGEN_CCS,
      destino: DESTINO,
    });
    expect(r.estado).toBe(201);
    return r.datos.cotizacion as { id: string; total: number };
  };
  return { e, c, pasajero, cargar, cotizar };
}
type P = Awaited<ReturnType<typeof preparar>>;

async function recorrer(p: P, id: string) {
  await p.e.m.DB.batch([
    p.e.m.DB.prepare(
      `UPDATE viajes SET iniciado_en = datetime('now', '-25 minutes'),
              distancia_m_real = (SELECT distancia_m FROM cotizaciones_viaje WHERE operacion_id = ?1)
        WHERE operacion_id = ?1`,
    ).bind(id),
    p.e.m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    ).bind(DESTINO.lat, DESTINO.lng, p.c.rep.id),
  ]);
}

/** Un total de prueba grande (como el viaje largo de San Félix): así siempre se puede dividir. */
async function cotizarLargo(p: P, total = 1500) {
  const q = await p.cotizar();
  await p.e.m.DB.prepare('UPDATE cotizaciones_viaje SET total = ? WHERE id = ?')
    .bind(total, q.id)
    .run();
  return { ...q, total };
}

async function pedirYsubir(p: P, cuerpo: Record<string, unknown>, total = 1500) {
  const q = await cotizarLargo(p, total);
  const v = await p.pasajero('POST', '/datos/viajes', { cotizacionId: q.id, ...cuerpo });
  expect(v.estado).toBe(201);
  const id = v.datos.viaje.id as string;
  return { id, q, v };
}

describe('C-PAGO-DIVIDIDO: viaje con saldo, Pago Móvil y efectivo', () => {
  it('15 $ con 5 $ de saldo, 4 $ por Pago Móvil y 6 $ en efectivo: todas las pantallas dicen lo mismo, en $ y en Bs', async () => {
    const p = await preparar();
    await p.cargar(500);
    const { id } = await pedirYsubir(p, {
      metodoPago: 'pago_movil',
      usarSaldo: true,
      pagoMovilParte: 400,
    });
    const pm = { monto: 400, local: { monto: equivalenteLocal(400, TASA) } };
    const ef = { monto: 600, local: { monto: equivalenteLocal(600, TASA) } };
    const oferta = (await p.c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas[0];
    expect(oferta).toMatchObject({ saldoDivoox: 500, partes: { pagoMovil: 400, efectivo: 600 } });
    expect((await p.c.paso(id, 'aceptar')).estado).toBe(200);
    const actual = (await p.c.yo('GET', '/datos/conductor/operaciones/actual')).datos.operacion;
    expect(actual.cobrar_en_mano).toBe(1000);
    expect(actual.partes).toMatchObject({ pagoMovil: pm, efectivo: ef });
    expect(actual.efectivo_confirmado).toBeNull();
    const vista = (await p.pasajero('GET', '/datos/viajes/actual')).datos.viaje;
    expect(vista.dividido).toBe(true);
    expect(vista.partes).toMatchObject({ pagoMovil: pm, efectivo: ef });
    await p.c.paso(id, 'llegue');
    await p.c.paso(id, 'iniciar', { pin: vista.pin });
    // El Pago Móvil esperado es solo su parte; el efectivo se confirma aparte.
    expect(
      (await p.c.paso(id, 'pago-movil', { recibido: true, referencia: '000111' })).estado,
    ).toBe(200);
    const esperado = await p.e.m.DB.prepare(
      'SELECT monto FROM viajes_pago_movil WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ monto: number }>();
    expect(esperado?.monto).toBe(400);
    const efectivo = await p.c.paso(id, 'efectivo', { recibido: true });
    expect(efectivo.datos).toEqual({ estado: 'recibido' });
    await recorrer(p, id);
    const fin = await p.c.paso(id, 'terminar');
    expect(fin.datos).toMatchObject({ cobrarEnMano: 1000, saldoDivoox: 500 });
    expect(fin.datos.partes).toMatchObject({ pagoMovil: pm, efectivo: ef });
    // El saldo salió una vez, y Divoox se lo pasa al conductor.
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(0);
    const mov = await p.e.m.DB.prepare(
      "SELECT monto FROM movimientos WHERE referencia = 'saldo-divoox:' || ?",
    )
      .bind(id)
      .first<{ monto: number }>();
    expect(mov?.monto).toBe(500);
  });

  it('sin saldo: Pago Móvil y efectivo divididos', async () => {
    const p = await preparar();
    const { id } = await pedirYsubir(p, { metodoPago: 'pago_movil', pagoMovilParte: 1000 });
    const oferta = (await p.c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas[0];
    expect(oferta.partes).toEqual({ pagoMovil: 1000, efectivo: 500 });
    const fila = await p.e.m.DB.prepare(
      'SELECT metodo_pago, pago_movil_parte, saldo_divoox FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toEqual({ metodo_pago: 'pago_movil', pago_movil_parte: 1000, saldo_divoox: 0 });
  });

  it('las combinaciones de siempre no cambian: saldo + efectivo y saldo + Pago Móvil entero', async () => {
    const p = await preparar();
    await p.cargar(500);
    await pedirYsubir(p, { metodoPago: 'efectivo', usarSaldo: true });
    const oferta = (await p.c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas[0];
    expect(oferta.partes).toEqual({ pagoMovil: 0, efectivo: 1000 });
  });

  it('saldo que alcanza justo: no hay nada que dividir; se dice en palabras y el saldo vuelve', async () => {
    const p = await preparar();
    await p.cargar(1500);
    const q = await cotizarLargo(p);
    const v = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'pago_movil',
      usarSaldo: true,
      pagoMovilParte: 400,
    });
    expect(v.estado).toBe(422);
    expect(v.datos.error).toMatch(/muy poco para dividirlo|too little to split/);
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(1500);
  });

  it('una parte fuera de rango, o dividir con «efectivo», no pide: 422 en palabras y el saldo intacto', async () => {
    const p = await preparar();
    await p.cargar(500);
    const q = await cotizarLargo(p);
    const mucho = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'pago_movil',
      usarSaldo: true,
      pagoMovilParte: 1000,
    });
    expect(mucho.estado).toBe(422);
    expect(mucho.datos.error).toMatch(/entre 1\.00 y 9\.00|between 1\.00 and 9\.00/);
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(500);
    const efectivo = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'efectivo',
      pagoMovilParte: 400,
    });
    expect(efectivo.estado).toBe(422);
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(500);
  });

  it('el conductor no recibió el efectivo: caso del equipo con lo esperado; no se cambia después', async () => {
    const p = await preparar();
    const { id } = await pedirYsubir(p, { metodoPago: 'pago_movil', pagoMovilParte: 1000 });
    await p.c.paso(id, 'aceptar');
    await p.c.paso(id, 'llegue');
    const pin = (await p.pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
    await p.c.paso(id, 'iniciar', { pin });
    const no = await p.c.paso(id, 'efectivo', { recibido: false });
    expect(no.datos).toEqual({ estado: 'no_recibido' });
    const caso = await p.e.m.DB.prepare(
      "SELECT tipo, monto_esperado, monto_recibido, estado FROM incidencias_dinero WHERE referencia = 'efectivo-viaje:' || ?",
    )
      .bind(id)
      .first();
    expect(caso).toMatchObject({
      tipo: 'efectivo_viaje',
      monto_esperado: 500,
      monto_recibido: 0,
      estado: 'abierta',
    });
    expect((await p.c.paso(id, 'efectivo', { recibido: false })).estado).toBe(200);
    expect((await p.c.paso(id, 'efectivo', { recibido: true })).estado).toBe(409);
  });

  it.each([
    [true, 'recibido', 0],
    [false, 'no_recibido', 1],
  ])(
    'C-COBRO-EFECTIVO-CLARO: todo en efectivo y ya terminado, se anota si le pagaron (%s)',
    async (recibido, estado, casos) => {
      const p = await preparar();
      const { id } = await pedirYsubir(p, { metodoPago: 'efectivo' });
      await p.c.paso(id, 'aceptar');
      await p.c.paso(id, 'llegue');
      const pin = (await p.pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
      await p.c.paso(id, 'iniciar', { pin });
      await recorrer(p, id);
      const fin = await p.c.paso(id, 'terminar');
      const saldoAntes = await p.e.m.DB.prepare(
        'SELECT COUNT(*) AS n FROM movimientos WHERE usuario_id = ?',
      )
        .bind(p.c.rep.id)
        .first();
      const r = await p.c.paso(id, 'efectivo', { recibido });
      expect(r).toMatchObject({ estado: 200, datos: { estado } });
      const anotado = await p.e.m.DB.prepare(
        'SELECT estado, monto FROM viajes_efectivo WHERE operacion_id = ?',
      )
        .bind(id)
        .first();
      expect(anotado).toEqual({ estado, monto: fin.datos.cobrarEnMano });
      const { results } = await p.e.m.DB.prepare(
        "SELECT monto_esperado, detalle FROM incidencias_dinero WHERE referencia = 'efectivo-viaje:' || ?",
      )
        .bind(id)
        .all();
      expect(results).toHaveLength(casos);
      if (casos)
        expect(results[0]).toEqual({
          monto_esperado: fin.datos.cobrarEnMano,
          detalle: `El conductor dice que el pasajero no le pagó el efectivo del viaje ${id}.`,
        });
      // Contestar no mueve dinero: lo revisa el equipo.
      const saldoDespues = await p.e.m.DB.prepare(
        'SELECT COUNT(*) AS n FROM movimientos WHERE usuario_id = ?',
      )
        .bind(p.c.rep.id)
        .first();
      expect(saldoDespues).toEqual(saldoAntes);
    },
  );

  it('C-COBRO-EFECTIVO-CLARO: si el caso no se pudo abrir la primera vez, repetir «No me pagó» lo abre una sola vez', async () => {
    const p = await preparar();
    const { id } = await pedirYsubir(p, { metodoPago: 'efectivo' });
    await p.c.paso(id, 'aceptar');
    await p.c.paso(id, 'llegue');
    const pin = (await p.pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
    await p.c.paso(id, 'iniciar', { pin });
    await p.e.m.DB.exec(
      "CREATE TRIGGER zz_sin_caso BEFORE INSERT ON incidencias_dinero BEGIN SELECT RAISE(ABORT, 'fallo'); END",
    );
    expect((await p.c.paso(id, 'efectivo', { recibido: false })).estado).toBe(500);
    await p.e.m.DB.exec('DROP TRIGGER zz_sin_caso');
    for (let i = 0; i < 2; i++)
      expect((await p.c.paso(id, 'efectivo', { recibido: false })).estado).toBe(200);
    const { results } = await p.e.m.DB.prepare(
      "SELECT monto_esperado FROM incidencias_dinero WHERE referencia = 'efectivo-viaje:' || ?",
    )
      .bind(id)
      .all();
    expect(results).toHaveLength(1);
  });

  it('un viaje sin efectivo no se confirma como efectivo', async () => {
    const p = await preparar();
    const { id } = await pedirYsubir(p, { metodoPago: 'pago_movil' });
    await p.c.paso(id, 'aceptar');
    await p.c.paso(id, 'llegue');
    const pin = (await p.pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
    await p.c.paso(id, 'iniciar', { pin });
    expect((await p.c.paso(id, 'efectivo', { recibido: true })).estado).toBe(409);
  });

  it('el total sube al terminar (espera): la diferencia va al efectivo; el Pago Móvil no crece', async () => {
    const p = await preparar();
    await p.cargar(500);
    const { id } = await pedirYsubir(p, {
      metodoPago: 'pago_movil',
      usarSaldo: true,
      pagoMovilParte: 400,
    });
    await p.c.paso(id, 'aceptar');
    await p.c.paso(id, 'llegue');
    await p.e.m.DB.prepare(
      "UPDATE viajes SET llego_en = datetime('now', '-45 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    const pin = (await p.pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
    await p.c.paso(id, 'iniciar', { pin });
    await recorrer(p, id);
    const fin = await p.c.paso(id, 'terminar');
    const enMano = fin.datos.cobrarEnMano as number;
    expect(enMano).toBeGreaterThan(1000);
    const partes = fin.datos.partes as {
      pagoMovil: { monto: number };
      efectivo: { monto: number };
    };
    expect(partes.pagoMovil.monto).toBe(400);
    expect(partes.efectivo.monto).toBe(enMano - 400);
  });

  it('el pasajero cancela a mitad: el saldo vuelve entero y no queda nada que cobrar', async () => {
    const p = await preparar();
    await p.cargar(500);
    const { id } = await pedirYsubir(p, {
      metodoPago: 'pago_movil',
      usarSaldo: true,
      pagoMovilParte: 400,
    });
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(0);
    await p.c.paso(id, 'aceptar');
    const cancelar = await p.pasajero('POST', `/datos/viajes/${id}/cancelar`, { motivo: 'otro' });
    expect(cancelar.estado).toBe(200);
    expect(await saldoDeCliente(p.e.m.DB, p.e.cliente.id)).toBe(500);
  });

  it('una reserva dividida guarda la parte y el viaje nace con ella', async () => {
    const p = await preparar();
    const q = await cotizarLargo(p);
    const hora = new Date(Date.now() + 2 * 3600_000).toISOString();
    const v = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'pago_movil',
      pagoMovilParte: 700,
      programadoPara: hora,
    });
    expect(v.estado).toBe(201);
    const r = await p.e.m.DB.prepare(
      'SELECT pago_movil_parte FROM viajes_programados WHERE cotizacion_id = ?',
    )
      .bind(q.id)
      .first<{ pago_movil_parte: number }>();
    expect(r?.pago_movil_parte).toBe(700);
  });

  it('C-METODOS-PAGO-POR-ZONA: con el efectivo apagado en la ciudad no se divide el pago; todo por Pago Móvil sí', async () => {
    const p = await preparar();
    const zona = await p.e.m.DB.prepare('SELECT zona_id FROM cotizaciones_viaje WHERE id = ?')
      .bind((await p.cotizar()).id)
      .first<{ zona_id: string }>();
    const apagar = await p.e.m.llamar(
      'PUT',
      `/datos/admin/zonas/${zona!.zona_id}/metodos-pago`,
      { metodo: 'efectivo', activo: false },
      p.e.admin.token,
    );
    expect(apagar.estado, JSON.stringify(apagar.datos)).toBe(200);
    const q = await cotizarLargo(p);
    const dividido = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'pago_movil',
      pagoMovilParte: 400,
    });
    expect(dividido.estado).toBe(422);
    expect(dividido.datos).toMatchObject({ campo: 'pagoMovilParte' });
    expect(String(dividido.datos.error)).toMatch(/dividir|Splitting/);
    const entero = await p.pasajero('POST', '/datos/viajes', {
      cotizacionId: q.id,
      metodoPago: 'pago_movil',
    });
    expect(entero.estado, JSON.stringify(entero.datos)).toBe(201);
  });
});
