import { describe, expect, it } from 'vitest';
import { PIEZAS_DE_OPERACION } from '../aprobadosNoElegibles';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import {
  CLAVE_CORTE_RESERVAS,
  CORTE_RESERVAS_REPARABLES,
  leerCorteReservas,
} from '../finanzas/conductor';
import { reservarComision } from '../internacional/libro';
import { aceptarOperacion, cambiarEstadoViaje, liberarViaje } from '../operaciones';
import { repararReservasColgadas } from '../reservasColgadas';
import { soltarPedido } from './operacion';

/**
 * C-RESERVA-VIAJE-DEVUELTA (16 dic 2026, aprobado por Gerencia; dinero de conductores) — todos los
 * países. El 15 dic un pasajero canceló en El Vigía y la petición se cortó entre «cancelado» y la
 * devolución: 0,69 USD de comisión del conductor quedaron apartados y el reintento respondía «ok»
 * sin devolver. Estas pruebas cortan cada camino entre los dos pasos (el estado ya cambió, la
 * devolución no llegó) y exigen que el reintento, el lote o el reloj la terminen.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const TARIFA = {
  base: 150,
  porKm: 60,
  porMinuto: 12,
  minimo: 400,
  porMinutoEspera: 20,
  cancelacionGratisS: 120,
  cargoCancelacion: 150,
};

async function listo() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  await m.DB.prepare(
    `INSERT INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
     VALUES ('pol-ride', 'ride', 'conductor', 'US', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`,
  ).run();
  return { m, admin, cliente };
}
type E = Awaited<ReturnType<typeof listo>>;

const recargar = (e: E, cuenta: string, monto: number) =>
  e.m.DB.prepare(
    "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, 'prepago', 'US', 'USD', ?, 'recarga_prueba', ?)",
  )
    .bind(crypto.randomUUID(), cuenta, monto, `recarga-prueba:${cuenta}:${monto}`)
    .run();
const bolsillo = async (e: E, cuenta: string, b: string) =>
  Number(
    (
      await e.m.DB.prepare(
        'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = ?',
      )
        .bind(cuenta, b)
        .first<{ s: number }>()
    )?.s,
  );
async function pedir(e: E, token = e.cliente.token) {
  const c = (
    await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      token,
    )
  ).datos.cotizacion;
  return (
    await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: c.id, metodoPago: 'efectivo', aceptaDeuda: true },
      token,
    )
  ).datos.viaje.id as string;
}
const post = (e: E, ruta: string, token: string, clave: string, cuerpo: object = {}) =>
  e.m.crudo(ruta, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'idempotency-key': clave,
    },
    body: JSON.stringify(cuerpo),
  });

/** Un viaje aceptado, con la comisión apartada al conductor. */
async function aceptado(e: E) {
  const cond = await conductorDeMoto(e.m, ORIGEN);
  await recargar(e, cond.id, 10_000);
  const id = await pedir(e);
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  expect(await bolsillo(e, cond.id, 'reservado')).toBeGreaterThan(0);
  return { cond, id };
}

describe('C-RESERVA-VIAJE-DEVUELTA: el corte entre cambiar el estado y devolver', () => {
  it('pasajero: el primer intento canceló y se cortó; el reintento devuelve la comisión', async () => {
    const e = await listo();
    const { cond, id } = await aceptado(e);
    const clave = 'cancelar-corte-pasajero';
    // El primer intento llegó a cancelar el viaje y se cortó ahí (la base saturada del 15 dic).
    expect(
      await cambiarEstadoViaje(e.m.DB, {
        operacionId: id,
        desde: 'asignado',
        hacia: 'cancelado',
        actor: 'cliente',
        actorId: e.cliente.id,
        clave: `cancelar-cliente:${id}:${clave}`,
        motivo: 'cancelado_por_pasajero',
      }),
    ).toBe(true);
    expect(await bolsillo(e, cond.id, 'reservado')).toBeGreaterThan(0); // así quedó el 15 dic
    // La app reintenta con la misma clave.
    const r = await post(e, `/datos/viajes/${id}/cancelar`, e.cliente.token, clave);
    expect(r.status).toBe(200);
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, cond.id, 'prepago')).toBe(10_000);
    // Un tercer intento no devuelve dos veces.
    expect((await post(e, `/datos/viajes/${id}/cancelar`, e.cliente.token, clave)).status).toBe(
      200,
    );
    expect(await bolsillo(e, cond.id, 'prepago')).toBe(10_000);
  });

  it('conductor: soltó y se cortó; el reintento devuelve lo suyo y no toca al que lo tomó después', async () => {
    const e = await listo();
    const { cond, id } = await aceptado(e);
    const clave = 'liberar-corte-conductor';
    expect(
      await liberarViaje(e.m.DB, {
        operacionId: id,
        conductorId: cond.id,
        motivo: 'prueba',
        clave: `liberar:${id}:${cond.id}:${clave}`,
      }),
    ).toBe(true);
    // Otro conductor lo toma (su comisión nace DESPUÉS de soltarlo).
    const otro = await conductorDeMoto(e.m, { lat: ORIGEN.lat + 0.002, lng: ORIGEN.lng });
    await recargar(e, otro.id, 10_000);
    await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token);
    expect(await otro.paso(id, 'aceptar')).toBe(200);
    const delOtro = await bolsillo(e, otro.id, 'reservado');
    expect(delOtro).toBeGreaterThan(0);
    const r = await post(e, `/datos/conductor/operaciones/${id}/liberar`, cond.token, clave, {
      motivo: 'prueba',
    });
    expect(r.status).toBe(200);
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, cond.id, 'prepago')).toBe(10_000);
    expect(await bolsillo(e, otro.id, 'reservado')).toBe(delOtro);
  });

  it('«buscar otro conductor»: se cortó antes de devolver; el reintento le devuelve al que soltó', async () => {
    const e = await listo();
    const { cond, id } = await aceptado(e);
    const clave = 'otro-conductor-corte';
    expect(
      await cambiarEstadoViaje(e.m.DB, {
        operacionId: id,
        desde: 'asignado',
        hacia: 'buscando',
        actor: 'cliente',
        actorId: e.cliente.id,
        clave: `otro-conductor:${id}:${clave}`,
        motivo: 'cliente_pidio_otro_conductor',
      }),
    ).toBe(true);
    const r = await post(e, `/datos/viajes/${id}/otro-conductor`, e.cliente.token, clave);
    expect(r.status).toBe(200);
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, cond.id, 'prepago')).toBe(10_000);
  });

  it('comida: el pedido soltado y su comisión liberada van en el mismo lote', async () => {
    const m = mundo();
    const cliente = await m.cuenta('cliente', 'Cliente Prueba');
    const dueno = await m.cuenta('restaurante', 'Dueño Prueba');
    const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
    const rest = `rest-${crypto.randomUUID().slice(0, 8)}`;
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES (?, ?, 'Restaurante de prueba', 25.77, -80.19, ?)",
    )
      .bind(rest, dueno.id, ZONA)
      .run();
    const ped = `ped-${crypto.randomUUID().slice(0, 8)}`;
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       VALUES (?, ?, ?, ?, 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400, 0, 0, 'basico', 'Dirección de prueba', 25.77, -80.19, datetime('now'), datetime('now'))`,
    )
      .bind(ped, cliente.id, rest, rep.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, 'prepago', 'US', 'USD', 1000, 'recarga_prueba', ?)",
    )
      .bind(crypto.randomUUID(), rep.id, `recarga-prueba:${rep.id}`)
      .run();
    expect(
      await reservarComision(m.DB, {
        pedidoId: ped,
        repartidorId: rep.id,
        pais: 'US',
        moneda: 'USD',
        monto: 120,
      }),
    ).toBe(true);
    // La base «se corta» justo después del lote que lo suelta: nada más llega.
    let cortado = false;
    const db = new Proxy(m.DB, {
      get(t, k) {
        if (k === 'batch')
          return async (s: D1PreparedStatement[]) => {
            if (cortado) throw new Error('petición cortada');
            const r = await t.batch(s);
            cortado = true;
            return r;
          };
        if (k === 'prepare')
          return (sql: string) => {
            if (cortado) throw new Error('petición cortada');
            return t.prepare(sql);
          };
        const v: unknown = Reflect.get(t, k);
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
    await soltarPedido(db, ped, rep.id, 'prueba').catch(() => undefined);
    const s = await m.DB.prepare(
      "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'reservado'",
    )
      .bind(rep.id)
      .first<{ s: number }>();
    expect(Number(s?.s)).toBe(0);
  });
});

describe('C-RESERVA-VIAJE-DEVUELTA: la reparación del reloj y su fecha de corte', () => {
  /** Una comisión apartada hace `minutos` minutos, como la deja `reservarComisionViaje`. */
  async function apartadaHace(e: E, op: string, conductor: string, minutos: number, monto = 69) {
    const r = `reserva_viaje:${op}:${conductor}`;
    for (const [b, mo] of [
      ['prepago', -monto],
      ['reservado', monto],
    ] as const)
      await e.m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
         VALUES (?, ?, ?, 'US', 'USD', ?, 'reserva_viaje:car', ?, datetime('now', ?))`,
      )
        .bind(crypto.randomUUID(), conductor, b, mo, `${r}:${b}`, `-${minutos} minutes`)
        .run();
  }
  async function cancelarHace(e: E, id: string, minutos: number) {
    await e.m.DB.prepare(
      "UPDATE viajes SET estado = 'cancelado', ultimo_actor = 'cliente', ultima_clave = ? WHERE operacion_id = ?",
    )
      .bind(`x-cancel-${id}`, id)
      .run();
    await e.m.DB.prepare("UPDATE operaciones SET actualizado_en = datetime('now', ?) WHERE id = ?")
      .bind(`-${minutos} minutes`, id)
      .run();
  }
  const marcarCorte = (e: E, hace: string) =>
    e.m.DB.prepare("INSERT OR REPLACE INTO config (clave, valor) VALUES (?, datetime('now', ?))")
      .bind(CLAVE_CORTE_RESERVAS, hace)
      .run();

  it('devuelve sola la comisión colgada de un viaje cancelado (desde el corte y de más de 10 min)', async () => {
    const e = await listo();
    await marcarCorte(e, '-1 hour');
    const id = await pedir(e);
    await apartadaHace(e, id, 'cond-colgado', 20);
    await cancelarHace(e, id, 15);
    const r = await repararReservasColgadas(e.m.DB);
    expect(r.viajes).toBe(1);
    expect(await bolsillo(e, 'cond-colgado', 'reservado')).toBe(0);
    expect(await bolsillo(e, 'cond-colgado', 'prepago')).toBe(0);
    expect((await repararReservasColgadas(e.m.DB)).viajes).toBe(0); // idempotente
    expect((await e.m.llamar('GET', '/datos/salud')).datos.piezas.viajes).toBe('ok');
  });

  it('NO toca lo apartado antes del corte: eso espera el sí de Richard (los 0,69 USD del 15 dic)', async () => {
    const e = await listo();
    await marcarCorte(e, '-5 minutes'); // el arreglo empezó a correr hace 5 minutos
    const id = await pedir(e);
    await apartadaHace(e, id, 'cond-antes', 120);
    await cancelarHace(e, id, 100);
    expect((await repararReservasColgadas(e.m.DB)).viajes).toBe(0);
    expect(await bolsillo(e, 'cond-antes', 'reservado')).toBe(69);
    // Soporte la ve en su lista y la devuelve a mano (con el sí de Richard), una vez.
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/reservas-colgadas',
      undefined,
      e.admin.token,
    );
    expect(lista.datos.reservas).toEqual([
      // Con nombre (o su id si la cuenta no está) y moneda: la pantalla de soporte los muestra.
      {
        operacionId: id,
        conductorId: 'cond-antes',
        monto: 69,
        nombre: 'cond-antes',
        moneda: 'USD',
      },
    ]);
    const d = await e.m.llamar(
      'POST',
      '/datos/admin/reservas-colgadas/devolver',
      { operacionId: id, conductorId: 'cond-antes' },
      e.admin.token,
    );
    expect(d.estado).toBe(200);
    expect(d.datos.devuelto).toBe(69);
    expect(await bolsillo(e, 'cond-antes', 'reservado')).toBe(0);
    expect(
      (
        await e.m.llamar(
          'POST',
          '/datos/admin/reservas-colgadas/devolver',
          { operacionId: id, conductorId: 'cond-antes' },
          e.admin.token,
        )
      ).estado,
    ).toBe(409);
  });

  it('nunca toca un viaje en curso de su conductor, ni una reserva de menos de 10 minutos', async () => {
    const e = await listo();
    await marcarCorte(e, '-1 hour');
    const { cond, id } = await aceptado(e);
    const suya = await bolsillo(e, cond.id, 'reservado');
    await e.m.DB.prepare(
      "UPDATE operaciones SET actualizado_en = datetime('now', '-30 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    // Otro pasajero (uno solo no tiene dos viajes a la vez: C-UN-VIAJE-UN-CONDUCTOR).
    const segundo = await e.m.cuenta('cliente', 'Pasajero Dos');
    const otro = await pedir(e, segundo.token);
    expect(otro).not.toBe(id);
    await apartadaHace(e, otro, 'cond-reciente', 3);
    await cancelarHace(e, otro, 15);
    expect((await repararReservasColgadas(e.m.DB)).viajes).toBe(0);
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(suya);
    expect(await bolsillo(e, 'cond-reciente', 'reservado')).toBe(69);
    // Ni soporte puede «devolver» la reserva de un viaje que sigue siendo suyo.
    expect(
      (
        await e.m.llamar(
          'POST',
          '/datos/admin/reservas-colgadas/devolver',
          { operacionId: id, conductorId: cond.id },
          e.admin.token,
        )
      ).estado,
    ).toBe(409);
  });

  it('comida: la comisión de un pedido que pasó a otro repartidor vuelve sola', async () => {
    const e = await listo();
    await marcarCorte(e, '-1 hour');
    const dueno = await e.m.cuenta('restaurante', 'Dueño Prueba');
    const rep = await e.m.cuenta('repartidor', 'Repartidor Uno');
    const otro = await e.m.cuenta('repartidor', 'Repartidor Dos');
    const rest = `rest-${crypto.randomUUID().slice(0, 8)}`;
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES (?, ?, 'Restaurante de prueba', 25.77, -80.19, ?)",
    )
      .bind(rest, dueno.id, ZONA)
      .run();
    const ped = `ped-${crypto.randomUUID().slice(0, 8)}`;
    await e.m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       VALUES (?, ?, ?, ?, 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400, 0, 0, 'basico', 'Dirección de prueba', 25.77, -80.19, datetime('now'), datetime('now'))`,
    )
      .bind(ped, e.cliente.id, rest, otro.id)
      .run();
    for (const [b, mo] of [
      ['prepago', -120],
      ['reservado', 120],
    ] as const)
      await e.m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en)
         VALUES (?, ?, ?, 'US', 'USD', ?, 'reserva_comision', ?, ?, datetime('now', '-20 minutes'))`,
      )
        .bind(crypto.randomUUID(), rep.id, b, mo, ped, `reserva:${ped}:${rep.id}:${b}`)
        .run();
    const r = await repararReservasColgadas(e.m.DB);
    expect(r.comida).toBe(1);
    expect(await bolsillo(e, rep.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, rep.id, 'prepago')).toBe(0);
    expect((await repararReservasColgadas(e.m.DB)).comida).toBe(0);
  });

  it('C-RESERVA-POR-VUELTA: lo apartado de un viaje que él terminó se cobra, no se devuelve', async () => {
    const e = await listo();
    await marcarCorte(e, '-1 hour');
    const cond = await conductorDeMoto(e.m, ORIGEN);
    await recargar(e, cond.id, 10_000);
    const id = await pedir(e);
    const { vehiculo } = (await e.m.DB.prepare(
      'SELECT vehiculo_id AS vehiculo FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ vehiculo: string }>())!;
    // Se queda con el viaje sin pasar por la ruta que aparta (la reserva se pone abajo, con su hora).
    const tomado = await aceptarOperacion(e.m.DB, {
      operacionId: id,
      conductorId: cond.id,
      vehiculoId: vehiculo,
      clave: 'acepta',
    });
    expect(tomado.resultado).toBe('tomada');
    expect(await cond.paso(id, 'llegue')).toBe(200);
    const { pin } = (await e.m.DB.prepare(
      'SELECT pin_recogida AS pin FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ pin: string }>())!;
    expect(await cond.paso(id, 'iniciar', { pin })).toBe(200);
    expect(await cond.paso(id, 'terminar', { fueraDestino: 'confirmado' })).toBe(200);
    await apartadaHace(e, id, cond.id, 20); // «terminar» se cortó antes de cobrarla
    expect((await repararReservasColgadas(e.m.DB)).cobradas).toBe(0); // recién terminado: se espera
    await e.m.DB.prepare(
      "UPDATE operaciones SET actualizado_en = datetime('now', '-15 minutes') WHERE id = ?",
    )
      .bind(id)
      .run();
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ viajes: 0, cobradas: 1 });
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, cond.id, 'prepago')).toBe(10_000 - 69);
    expect(await bolsillo(e, 'tumbite', 'comisiones')).toBe(69);
    expect((await repararReservasColgadas(e.m.DB)).cobradas).toBe(0);
  });

  it('C-RESERVA-POR-VUELTA: lo ya cerrado, por mucho que sea, no tapa lo que quedó colgado', async () => {
    const e = await listo();
    await marcarCorte(e, '-3 hours');
    const dueno = await e.m.cuenta('restaurante', 'Dueño Prueba');
    const rep = await e.m.cuenta('repartidor', 'Repartidor Uno');
    const otro = await e.m.cuenta('repartidor', 'Repartidor Dos');
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES ('rest-c', ?, 'Restaurante de prueba', 25.77, -80.19, ?)",
    )
      .bind(dueno.id, ZONA)
      .run();
    // Trescientos viajes y sesenta pedidos ya cobrados, más viejos que los dos que quedaron colgados.
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       SELECT 'ped' || i, ?1, 'rest-c', ?2, CASE i WHEN 0 THEN 'aceptado' ELSE 'entregado' END, '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400, 0, 0, 'basico', 'Dirección de prueba', 25.77, -80.19, datetime('now'), datetime('now') FROM n`,
    )
      .bind(e.cliente.id, otro.id)
      .run();
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300),
            pata(m, viaje, comida) AS (VALUES (1, 'reservado', 'reserva'), (-1, 'cobrada:reservado', 'comision'))
       INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en)
       SELECT 'v' || i || viaje, 'cond-x', 'reservado', 'US', 'USD', m, 'prueba', NULL,
              'reserva_viaje:viejo' || i || ':cond-x:' || viaje, datetime('now', '-90 minutes') FROM n, pata
        UNION ALL
       SELECT 'c' || i || comida, 'cond-x', 'reservado', 'US', 'USD', m, 'prueba', 'ped' || i,
              comida || ':ped' || i || ':cond-x:reservado', datetime('now', '-60 minutes') FROM n, pata WHERE i <= 60`,
    ).run();
    // Colgados: un viaje cancelado y un pedido que pasó a otro repartidor.
    const id = await pedir(e);
    await apartadaHace(e, id, 'cond-colgado', 20);
    await cancelarHace(e, id, 15);
    await e.m.DB.prepare(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en)
       VALUES ('colgada-c', ?1, 'reservado', 'US', 'USD', 120, 'reserva_comision', 'ped0', 'reserva:ped0:' || ?1 || ':reservado', datetime('now', '-20 minutes'))`,
    )
      .bind(rep.id)
      .run();
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ viajes: 1, comida: 1 });
    expect(await bolsillo(e, 'cond-colgado', 'reservado')).toBe(0);
    expect(await bolsillo(e, rep.id, 'reservado')).toBe(0);
  });

  it('C-RESERVA-POR-VUELTA: lo que sigue en curso, por mucho que sea, no tapa lo que quedó colgado', async () => {
    const e = await listo();
    await marcarCorte(e, '-3 hours');
    const dueno = await e.m.cuenta('restaurante', 'Dueño Prueba');
    const rep = await e.m.cuenta('repartidor', 'Repartidor Uno');
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES ('rest-c', ?, 'Restaurante de prueba', 25.77, -80.19, ?)",
    )
      .bind(dueno.id, ZONA)
      .run();
    // Sesenta pedidos que el repartidor todavía lleva, cada uno con su comisión apartada, más viejos
    // que el viaje que quedó colgado.
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       SELECT 'ped' || i, ?1, 'rest-c', ?2, 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400, 0, 0, 'basico', 'Dirección de prueba', 25.77, -80.19, datetime('now'), datetime('now') FROM n`,
    )
      .bind(e.cliente.id, rep.id)
      .run();
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
       INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en)
       SELECT 'c' || i, ?1, 'reservado', 'US', 'USD', 120, 'reserva_comision', 'ped' || i,
              'reserva:ped' || i || ':' || ?1 || ':reservado', datetime('now', '-60 minutes') FROM n`,
    )
      .bind(rep.id)
      .run();
    // Y un viaje que un conductor todavía hace, con su comisión apartada hace una hora.
    const cond = await conductorDeMoto(e.m, ORIGEN);
    await recargar(e, cond.id, 10_000);
    const enCurso = await pedir(e);
    const { vehiculo } = (await e.m.DB.prepare(
      'SELECT vehiculo_id AS vehiculo FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(enCurso)
      .first<{ vehiculo: string }>())!;
    const tomado = await aceptarOperacion(e.m.DB, {
      operacionId: enCurso,
      conductorId: cond.id,
      vehiculoId: vehiculo,
      clave: 'acepta',
    });
    expect(tomado.resultado).toBe('tomada');
    await apartadaHace(e, enCurso, cond.id, 60);
    // Colgado: el viaje cancelado de otro pasajero.
    const otro = await e.m.cuenta('cliente', 'Cliente Dos');
    const id = await pedir(e, otro.token);
    expect(id).not.toBe(enCurso);
    await apartadaHace(e, id, 'cond-colgado', 20);
    await cancelarHace(e, id, 15);
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({
      viajes: 1,
      comida: 0,
      cobradas: 0,
    });
    expect(await bolsillo(e, 'cond-colgado', 'reservado')).toBe(0);
    // Lo que siguen haciendo no se toca: ni el viaje en curso ni los pedidos.
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(69);
    expect(await bolsillo(e, rep.id, 'reservado')).toBe(60 * 120);
  });

  it('el corte nunca es anterior al piso del código, y mirar la lista no escribe nada', async () => {
    const e = await listo();
    await e.m.llamar('GET', '/datos/admin/reservas-colgadas', undefined, e.admin.token);
    expect(
      await e.m.DB.prepare('SELECT 1 FROM config WHERE clave = ?')
        .bind(CLAVE_CORTE_RESERVAS)
        .first(),
    ).toBeNull();
    await e.m.DB.prepare("INSERT INTO config (clave, valor) VALUES (?, '2026-12-15 00:00:00')")
      .bind(CLAVE_CORTE_RESERVAS)
      .run();
    expect(await leerCorteReservas(e.m.DB)).toBe(CORTE_RESERVAS_REPARABLES);
    expect(CORTE_RESERVAS_REPARABLES > '2026-12-15 16:04:23').toBe(true); // la del 15 dic, fuera
  });

  /** Un pedido de comida que pasó a otro repartidor, con la comisión del primero apartada hace `minutos`. */
  async function pedidoAjenoHace(e: E, minutos: number) {
    const dueno = await e.m.cuenta('restaurante', 'Dueño Prueba');
    const rep = await e.m.cuenta('repartidor', 'Repartidor Uno');
    const otro = await e.m.cuenta('repartidor', 'Repartidor Dos');
    const rest = `rest-${crypto.randomUUID().slice(0, 8)}`;
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES (?, ?, 'Restaurante de prueba', 25.77, -80.19, ?)",
    )
      .bind(rest, dueno.id, ZONA)
      .run();
    const ped = `ped-${crypto.randomUUID().slice(0, 8)}`;
    await e.m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       VALUES (?, ?, ?, ?, 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400, 0, 0, 'basico', 'Dirección de prueba', 25.77, -80.19, datetime('now'), datetime('now'))`,
    )
      .bind(ped, e.cliente.id, rest, otro.id)
      .run();
    for (const [b, mo] of [
      ['prepago', -120],
      ['reservado', 120],
    ] as const)
      await e.m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en)
         VALUES (?, ?, ?, 'US', 'USD', ?, 'reserva_comision', ?, ?, datetime('now', ?))`,
      )
        .bind(
          crypto.randomUUID(),
          rep.id,
          b,
          mo,
          ped,
          `reserva:${ped}:${rep.id}:${b}`,
          `-${minutos} minutes`,
        )
        .run();
    return rep;
  }

  /** Un viaje que su conductor terminó por la app, sin comisión apartada (se pone abajo, con su hora). */
  async function terminadoPor(e: E, token = e.cliente.token) {
    const cond = await conductorDeMoto(e.m, ORIGEN);
    await recargar(e, cond.id, 10_000);
    const id = await pedir(e, token);
    const { vehiculo } = (await e.m.DB.prepare(
      'SELECT vehiculo_id AS vehiculo FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ vehiculo: string }>())!;
    const tomado = await aceptarOperacion(e.m.DB, {
      operacionId: id,
      conductorId: cond.id,
      vehiculoId: vehiculo,
      clave: `acepta-${id}`,
    });
    expect(tomado.resultado).toBe('tomada');
    expect(await cond.paso(id, 'llegue')).toBe(200);
    const { pin } = (await e.m.DB.prepare(
      'SELECT pin_recogida AS pin FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ pin: string }>())!;
    expect(await cond.paso(id, 'iniciar', { pin })).toBe(200);
    expect(await cond.paso(id, 'terminar', { fueraDestino: 'confirmado' })).toBe(200);
    return { cond, id };
  }
  const actualizadoHace = (e: E, id: string, minutos: number) =>
    e.m.DB.prepare("UPDATE operaciones SET actualizado_en = datetime('now', ?) WHERE id = ?")
      .bind(`-${minutos} minutes`, id)
      .run();
  const salud = async (e: E) => (await e.m.llamar('GET', '/datos/salud')).datos;

  it('C-RESERVA-SIN-VENTANA: lo colgado viejo se arregla aunque después haya cientos de reservas más nuevas', async () => {
    const e = await listo();
    await marcarCorte(e, '-3 hours');
    // Colgados VIEJOS: un viaje cancelado y un pedido que pasó a otro repartidor, de hace dos horas.
    const id = await pedir(e);
    await apartadaHace(e, id, 'cond-viejo', 120);
    await cancelarHace(e, id, 110);
    const rep = await pedidoAjenoHace(e, 120);
    // Después, trescientos viajes ya cobrados: seiscientas filas de lo apartado, todas más nuevas.
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300),
            pata(m, viaje) AS (VALUES (1, 'reservado'), (-1, 'cobrada:reservado'))
       INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
       SELECT 'v' || i || viaje, 'cond-x', 'reservado', 'US', 'USD', m, 'prueba',
              'reserva_viaje:nuevo' || i || ':cond-x:' || viaje, datetime('now', '-30 minutes') FROM n, pata`,
    ).run();
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ viajes: 1, comida: 1 });
    expect(await bolsillo(e, 'cond-viejo', 'reservado')).toBe(0);
    expect(await bolsillo(e, rep.id, 'reservado')).toBe(0);
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ viajes: 0, comida: 0 });
  });

  it('C-RESERVA-SIN-VENTANA: la salud avisa lo que lleva más de una hora sin arreglarse, sin tumbar el sitio', async () => {
    const e = await listo();
    await marcarCorte(e, '-3 hours');
    expect(PIEZAS_DE_OPERACION.has('reservasColgadas')).toBe(true);
    // Lo que la reparación todavía tiene tiempo de arreglar no se ve en rojo: un viaje recién
    // cancelado y uno que su conductor terminó hace 5 minutos con la comisión de hace dos horas.
    const reciente = await pedir(e);
    await apartadaHace(e, reciente, 'cond-reciente', 20);
    await cancelarHace(e, reciente, 15);
    const otro = await e.m.cuenta('cliente', 'Cliente Dos');
    const { cond, id } = await terminadoPor(e, otro.token);
    await apartadaHace(e, id, cond.id, 120);
    await actualizadoHace(e, id, 5);
    expect((await salud(e)).piezas.reservasColgadas).toBe('ok');
    // Ni lo que un conductor sigue haciendo, por vieja que sea su reserva.
    const tercero = await e.m.cuenta('cliente', 'Cliente Tres');
    // El primer conductor ya se desconectó: el viaje en curso es del segundo (C-RADIO-OFERTA-PRECIO:
    // al terminar vuelve a la recogida y, conectado, la oferta le llegaría a él primero).
    await e.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(cond.id)
      .run();
    const cond2 = await conductorDeMoto(e.m, ORIGEN);
    await recargar(e, cond2.id, 10_000);
    const enCurso = await pedir(e, tercero.token);
    const { vehiculo } = (await e.m.DB.prepare(
      'SELECT vehiculo_id AS vehiculo FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(enCurso)
      .first<{ vehiculo: string }>())!;
    expect(
      (
        await aceptarOperacion(e.m.DB, {
          operacionId: enCurso,
          conductorId: cond2.id,
          vehiculoId: vehiculo,
          clave: 'acepta-en-curso',
        })
      ).resultado,
    ).toBe('tomada');
    await apartadaHace(e, enCurso, cond2.id, 120);
    expect((await salud(e)).piezas.reservasColgadas).toBe('ok');
    // Terminó hace más de una hora y nadie la cobró: rojo. La pieza es de operación: el sitio sigue.
    await actualizadoHace(e, id, 70);
    expect((await salud(e)).piezas.reservasColgadas).toBe('error');
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ viajes: 1, cobradas: 1 });
    expect((await salud(e)).piezas.reservasColgadas).toBe('ok');
    // Un viaje cancelado y un pedido ajeno de hace dos horas que la reparación no alcanzó: rojo
    // hasta que se arreglan.
    const cuarto = await e.m.cuenta('cliente', 'Cliente Cuatro');
    const viejo = await pedir(e, cuarto.token);
    await apartadaHace(e, viejo, 'cond-viejo', 120);
    await cancelarHace(e, viejo, 110);
    expect((await salud(e)).piezas.reservasColgadas).toBe('error');
    await repararReservasColgadas(e.m.DB);
    expect((await salud(e)).piezas.reservasColgadas).toBe('ok');
    await pedidoAjenoHace(e, 120);
    expect((await salud(e)).piezas.reservasColgadas).toBe('error');
    expect(await repararReservasColgadas(e.m.DB)).toMatchObject({ comida: 1 });
    expect((await salud(e)).piezas.reservasColgadas).toBe('ok');
  });

  it('un viaje que su conductor terminó sin su comisión cobrada no pasa callado (pieza «viajes»)', async () => {
    // Lo que deja «aceptar» cuando el viaje ya es suyo y no alcanza para volver a apartar: otra
    // petición suya devolvió lo apartado y nada se cobra al terminar (viajes.ts, «comision-al-aceptar»).
    const e = await listo();
    await marcarCorte(e, '-3 hours');
    const { cond, id } = await terminadoPor(e);
    await actualizadoHace(e, id, 15);
    expect((await salud(e)).piezas.viajes).toBe('ok');
    await apartadaHace(e, id, cond.id, 40);
    for (const [b, mo] of [
      ['reservado', -69],
      ['prepago', 69],
    ] as const)
      await e.m.DB.prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
         VALUES (?, ?, ?, 'US', 'USD', ?, 'reserva_viaje:car', ?, datetime('now', '-35 minutes'))`,
      )
        .bind(crypto.randomUUID(), cond.id, b, mo, `reserva_viaje:${id}:${cond.id}:devuelta:${b}`)
        .run();
    expect(await bolsillo(e, cond.id, 'reservado')).toBe(0);
    expect(await bolsillo(e, 'tumbite', 'comisiones')).toBe(0);
    const s = await salud(e);
    expect(s.piezas.viajes).toBe('error');
    // Nada sigue apartado: la reparación no tiene qué arreglar y su pieza sigue en verde.
    expect(s.piezas.reservasColgadas).toBe('ok');
  });
});
