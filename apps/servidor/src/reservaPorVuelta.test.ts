import { afterEach, describe, expect, it, vi } from 'vitest';
import { cobrarReservaViaje, devolverReservaViaje, reservaDeViaje } from './finanzas/conductor';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { mundoPago } from './pruebas/pagoComidaVe';
import { aceptarOperacion } from './operaciones';
import { saludViajes } from './rutas/viajesPasajero';

/**
 * C-RESERVA-POR-VUELTA (16 dic 2026, orden de Gerencia; dinero de Divoox y de los conductores) —
 * todos los países. Un mismo viaje o pedido puede volver a llegarle al mismo conductor. En cada
 * vuelta su comisión se aparta de nuevo, al terminar se cobra UNA vez y, si no se hace, vuelve toda.
 */
afterEach(() => vi.unstubAllGlobals());

async function escena() {
  vi.stubGlobal('fetch', async () => Response.json({ data: [{ status: 'ok' }] }));
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBeLessThan(300);
  const c = await conductorListoVe(e, 2000);
  const uno = async <T>(sql: string, ...v: unknown[]) =>
    (await e.m.DB.prepare(sql)
      .bind(...v)
      .first<T>())!;
  const bolsillo = async (b: 'prepago' | 'reservado') =>
    Number(
      (
        await uno<{ s: number }>(
          'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = ?',
          c.rep.id,
          b,
        )
      ).s,
    );
  const filas = async () => Number((await uno<{ n: number }>('SELECT COUNT(*) AS n FROM libro')).n);
  /** Lo que ese viaje le dejó a Divoox y en cuántas filas. */
  const comision = (id: string) =>
    uno<{ n: number; s: number }>(
      `SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS s FROM libro
        WHERE bolsillo = 'comisiones' AND referencia >= ?1 AND referencia < ?2`,
      `reserva_viaje:${id}:`,
      `reserva_viaje:${id};`,
    );
  const aceptar = (id: string) => c.paso(id, 'aceptar');
  /** Llegar, empezar con el código y terminar. Devuelve la respuesta de «terminar». */
  const recorrer = async (id: string) => {
    expect((await c.paso(id, 'llegue')).estado).toBe(200);
    const { pin } = await uno<{ pin: string }>(
      'SELECT pin_recogida AS pin FROM viajes WHERE operacion_id = ?',
      id,
    );
    expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
    return c.paso(id, 'terminar', { fueraDestino: 'confirmado' });
  };
  /** Ocupado con otra cosa: la oferta sigue abierta, pero no se puede quedar con el viaje. */
  const ocupar = () =>
    e.m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(c.rep.id)
      .run();
  const desocupar = () =>
    e.m.DB.prepare('DELETE FROM conductor_ocupacion WHERE conductor_id = ?').bind(c.rep.id).run();
  const vencerOferta = (id: string) =>
    e.m.DB.prepare(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-31 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
  return {
    e,
    c,
    db: e.m.DB,
    uno,
    bolsillo,
    filas,
    comision,
    aceptar,
    recorrer,
    ocupar,
    desocupar,
    vencerOferta,
  };
}

/** Corta la base una vez, justo cuando llega una consulta que cumple `cual`. */
function cortarUnaVez(db: D1Database, cual: RegExp) {
  const prepare = db.prepare.bind(db);
  let cortado = false;
  db.prepare = (sql: string) => {
    if (!cortado && cual.test(sql)) {
      cortado = true;
      throw new Error('D1 DB is overloaded. Too many requests queued.');
    }
    return prepare(sql);
  };
}

describe('C-RESERVA-POR-VUELTA · viajes', () => {
  it('la oferta cerrada no mueve nada; si vuelve y la acepta a tiempo, la comisión se cobra una vez', async () => {
    const x = await escena();
    // El viaje de referencia: se acepta a la primera.
    const normal = await pedirMotoVe(x.e, 'efectivo');
    expect((await x.aceptar(normal.id)).estado).toBe(200);
    expect((await x.recorrer(normal.id)).estado).toBe(200);
    const cobrado = await x.comision(normal.id);
    expect(cobrado.s).toBeGreaterThan(0);

    const id = (await pedirMotoVe(x.e, 'efectivo')).id;
    await x.vencerOferta(id);
    const [saldo, filas] = [await x.bolsillo('prepago'), await x.filas()];
    const tarde = await x.aceptar(id);
    expect(tarde.estado).toBe(409);
    expect(tarde.datos.error).toBe('This offer is no longer available.');
    expect(await x.filas()).toBe(filas); // ni una fila en el libro
    // Le vuelve a llegar (C-REOFERTA-VENCIDA) y la acepta a tiempo.
    await x.c.yo('GET', '/datos/conductor/operaciones/ofertas');
    expect((await x.aceptar(id)).estado).toBe(200);
    expect(await x.bolsillo('reservado')).toBe(cobrado.s);
    expect((await x.recorrer(id)).estado).toBe(200);
    expect(await x.comision(id)).toEqual(cobrado);
    expect(await x.bolsillo('reservado')).toBe(0);
    expect(saldo - (await x.bolsillo('prepago'))).toBe(cobrado.s);
  }, 60_000);

  it('a la tercera vuelta sigue apartando, y se cobra una sola vez', async () => {
    const x = await escena();
    const saldo = await x.bolsillo('prepago');
    const { id } = await pedirMotoVe(x.e, 'efectivo');
    await x.ocupar();
    for (const vuelta of [1, 2]) {
      const r = await x.aceptar(id);
      expect(r.estado, `vuelta ${vuelta}`).toBe(409);
      expect(await x.bolsillo('reservado')).toBe(0);
      expect(await x.bolsillo('prepago')).toBe(saldo);
    }
    await x.desocupar();
    expect((await x.aceptar(id)).estado).toBe(200);
    const apartado = await x.bolsillo('reservado');
    expect(apartado).toBeGreaterThan(0);
    expect((await reservaDeViaje(x.db, id, x.c.rep.id)).vuelta).toBe(3);
    expect((await x.recorrer(id)).estado).toBe(200);
    expect(await x.comision(id)).toEqual({ n: 1, s: apartado });
    expect(await x.bolsillo('reservado')).toBe(0);
    expect(await x.bolsillo('prepago')).toBe(saldo - apartado);
  }, 60_000);

  it('si el pasajero cancela en la segunda vuelta, vuelve todo a su saldo', async () => {
    const x = await escena();
    const saldo = await x.bolsillo('prepago');
    const { id } = await pedirMotoVe(x.e, 'efectivo');
    await x.ocupar();
    expect((await x.aceptar(id)).estado).toBe(409);
    await x.desocupar();
    expect((await x.aceptar(id)).estado).toBe(200);
    expect(await x.bolsillo('prepago')).toBeLessThan(saldo);
    const r = await x.e.m.crudo(`/datos/viajes/${id}/cancelar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${x.e.cliente.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'cancelar-segunda-vuelta',
      },
      body: JSON.stringify({ aceptaCargo: true }),
    });
    expect(r.status).toBe(200);
    expect(await x.bolsillo('reservado')).toBe(0);
    expect(await x.bolsillo('prepago')).toBe(saldo);
  }, 60_000);

  it('la comisión de un viaje suyo no vuelve: ni en curso ni si repite «aceptar» al terminar', async () => {
    const x = await escena();
    const { id } = await pedirMotoVe(x.e, 'efectivo');
    expect((await x.aceptar(id)).estado).toBe(200);
    const apartado = await x.bolsillo('reservado');
    expect(await devolverReservaViaje(x.db, id, x.c.rep.id, 'no_aceptado')).toBe(0);
    expect(await x.bolsillo('reservado')).toBe(apartado);
    // «Terminar» se corta antes de cobrar, y llega otra vez su «aceptar» de hace un rato.
    cortarUnaVez(x.db, /'\$\.tarifaServicio'\) AS INTEGER\), 0\) AS t/);
    expect((await x.recorrer(id)).estado).toBeGreaterThanOrEqual(500);
    expect((await x.aceptar(id)).estado).toBe(409);
    expect(await x.bolsillo('reservado')).toBe(apartado);
    expect(await cobrarReservaViaje(x.db, id, x.c.rep.id)).toBe(apartado);
  }, 60_000);

  it('«terminar» que se corta: el reintento cobra la comisión y deja el total', async () => {
    const x = await escena();
    const viaje = await pedirMotoVe(x.e, 'efectivo');
    expect((await x.aceptar(viaje.id)).estado).toBe(200);
    const apartado = await x.bolsillo('reservado');
    cortarUnaVez(x.db, /'\$\.tarifaServicio'\) AS INTEGER\), 0\) AS t/);
    expect((await x.recorrer(viaje.id)).estado).toBeGreaterThanOrEqual(500);
    const r = await x.c.paso(viaje.id, 'terminar', { fueraDestino: 'confirmado' });
    expect(r.estado).toBe(200);
    expect(r.datos.cobrarEnMano).toBe(viaje.total);
    expect(await x.bolsillo('reservado')).toBe(0);
    expect(await x.comision(viaje.id)).toEqual({ n: 1, s: apartado });
    expect(
      await x.uno('SELECT total_final_centavos AS t FROM viajes WHERE operacion_id = ?', viaje.id),
    ).toEqual({ t: viaje.total });
  }, 60_000);

  it('la salud se pone en rojo si lo apartado volvió a quien sí terminó el viaje', async () => {
    const x = await escena();
    const { id } = await pedirMotoVe(x.e, 'efectivo');
    await x.ocupar();
    expect((await x.aceptar(id)).estado).toBe(409); // apartada y devuelta
    await x.desocupar();
    // Se queda con el viaje sin pasar por la ruta que aparta, y lo termina.
    const { vehiculo_id } = await x.uno<{ vehiculo_id: string }>(
      'SELECT vehiculo_id FROM ofertas_operacion WHERE operacion_id = ?',
      id,
    );
    const tomado = await aceptarOperacion(x.db, {
      operacionId: id,
      conductorId: x.c.rep.id,
      vehiculoId: vehiculo_id,
      clave: 'sin-apartar',
    });
    expect(tomado.resultado).toBe('tomada');
    expect((await x.recorrer(id)).estado).toBe(200);
    expect((await x.comision(id)).n).toBe(0);
    const hace = (cuanto: string) =>
      x.db
        .prepare("UPDATE operaciones SET actualizado_en = datetime('now', ?) WHERE id = ?")
        .bind(cuanto, id)
        .run();
    await hace('-15 minutes');
    expect(await saludViajes(x.db)).toBe('error');
    await hace('-2 days'); // el aviso no se queda encendido para siempre
    expect(await saludViajes(x.db)).toBe('ok');
  }, 60_000);

  it('leer lo apartado va por el índice único de la referencia, no por todo el libro', async () => {
    const x = await escena();
    let sql = '';
    const espia = { prepare: (q: string) => ((sql = q), x.db.prepare(q)) } as unknown as D1Database;
    await reservaDeViaje(espia, 'viaje', 'conductor');
    const { results } = await x.db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind('reserva_viaje:viaje:conductor:', 'reserva_viaje:viaje:conductor;')
      .all<{ detail: string }>();
    expect(results.map((f) => f.detail).join(' ')).toContain('libro_referencia_unica');
  });
});

describe('C-RESERVA-POR-VUELTA · comida', () => {
  async function comida() {
    const p = await mundoPago(true, { comisionEnvioPb: 1500 });
    const db = p.e.m.DB;
    const rep = await p.conductor();
    const de = async (b: 'prepago' | 'reservado') =>
      Number(
        (
          await db
            .prepare(
              'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = ?',
            )
            .bind(rep.id, b)
            .first<{ s: number }>()
        )?.s,
      );
    const soltar = (id: string) =>
      p.e.m.llamar('POST', `/datos/repartidor/pedidos/${id}/soltar`, { motivo: 'otro' }, rep.token);
    /** El respiro de C-REOFERTA-UNICO ya pasó: se le vuelve a ofrecer. */
    const reofrecer = async (id: string) => {
      await db
        .prepare(
          "UPDATE ofertas SET creada_en = datetime('now', '-10 minutes') WHERE pedido_id = ?",
        )
        .bind(id)
        .run();
      expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
    };
    const ofrecido = async () => {
      const id = (await p.pedir()).datos.pedidoId as string;
      expect((await p.aceptarRest(id)).estado).toBe(200);
      expect((await p.ofertas(rep)).map((o) => o.id)).toContain(id);
      return id;
    };
    return { p, db, rep, de, soltar, reofrecer, ofrecido };
  }

  it('suelta el pedido, le vuelve a llegar y lo toma: la comisión se aparta en cada vuelta', async () => {
    const x = await comida();
    const saldo = await x.de('prepago');
    const id = await x.ofrecido();
    expect((await x.p.tomar(id, x.rep)).estado).toBe(200);
    const apartado = await x.de('reservado');
    expect(apartado).toBeGreaterThan(0);
    for (const vuelta of [2, 3]) {
      expect((await x.soltar(id)).estado).toBe(200);
      expect(await x.de('reservado')).toBe(0);
      expect(await x.de('prepago')).toBe(saldo);
      await x.reofrecer(id);
      expect((await x.p.tomar(id, x.rep)).estado).toBe(200);
      expect(await x.de('reservado'), `vuelta ${vuelta}`).toBe(apartado);
    }
  }, 60_000);

  it('si la base se corta al apartar, el pedido no queda suyo sin comisión', async () => {
    const x = await comida();
    const id = await x.ofrecido();
    const { prepare, batch } = x.db;
    let cortado = false;
    x.db.prepare = (sql: string) => {
      if (/'reservado', \?, \?, \?, 'reserva_comision'/.test(sql)) cortado = true;
      if (cortado) throw new Error('D1 DB is overloaded. Too many requests queued.');
      return prepare(sql);
    };
    x.db.batch = async (s: D1PreparedStatement[]) => {
      if (cortado) throw new Error('D1 DB is overloaded. Too many requests queued.');
      return batch(s);
    };
    expect((await x.p.tomar(id, x.rep)).estado).toBeGreaterThanOrEqual(500);
    expect(cortado).toBe(true);
    Object.assign(x.db, { prepare, batch });
    expect((await x.p.pedido(id))?.repartidor_id).toBeNull();
  }, 60_000);

  it('si otro repartidor ya lo tomó, se le dice y su saldo no se toca', async () => {
    const x = await comida();
    const id = await x.ofrecido();
    const otro = await x.p.e.m.cuenta('repartidor', 'Otro repartidor');
    await x.db.prepare('UPDATE pedidos SET repartidor_id = ? WHERE id = ?').bind(otro.id, id).run();
    const antes = await x.db.prepare('SELECT COUNT(*) AS n FROM libro').first();
    const r = await x.p.tomar(id, x.rep);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('Another driver already took this order.');
    expect(await x.db.prepare('SELECT COUNT(*) AS n FROM libro').first()).toEqual(antes);
  }, 60_000);
});
