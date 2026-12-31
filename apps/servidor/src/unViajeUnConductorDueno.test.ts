import { describe, expect, it } from 'vitest';
import {
  type Intento,
  TIPO_INTENTO_ACEPTAR,
  VENTANA_ACEPTACION_MS,
  elegirGanador,
  minutosHastaRecogida,
} from './aceptacionVentana';
import { cambiarEstadoViaje } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { cobrarDeudaComoAntes } from './pruebas/deudaEnMano';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026, orden de Richard) — todos los países, Moto, Carro y Envíos.
 * «Una vez que alguien agarra la carrera, más nadie puede tomarla, así sea por milisegundos. El primero
 * que la agarró se queda con ella.»
 *
 * Caso real (Guayana, 17 dic, pasajero Jhonatan): el primer conductor aceptó, llegó a la puerta, esperó
 * y soltó el viaje; se le ofreció a otro, que llegó a un punto vacío y marcó «no se presentó»: al pasajero
 * se le cobró y el cargo se le descontó al segundo conductor cuando se lo cobró en mano. En la base NO
 * hubo dos aceptaciones a la vez (la aceptación ya era una sola sentencia con condición); lo que faltaba:
 * 1) que cada paso comprobara el dueño DENTRO de su sentencia, no antes (un paso viejo del conductor
 *    que ya soltó no puede mover el viaje del nuevo);
 * 2) que un «no se presentó» en un viaje que ya tuvo otro conductor no cobre solo;
 * 3) una ruta del equipo para anular el cargo y devolver el dinero.
 * Cada prueba se vio en ROJO reintroduciendo el fallo (ver el candado).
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
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const uno = <T>(sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .first<T>();
  const pedir = async () => {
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
      { cotizacionId: c.id, metodoPago: 'efectivo' },
      cliente.token,
    );
  };
  /** Le ofrece el viaje a ese conductor (la oferta vigente, como la deja el reparto). */
  const ofrecer = (op: string, c: { id: string; vehiculo: string }) =>
    q(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
       VALUES (?, ?, ?, 'ofrecida', datetime('now', '+1 minute'))
       ON CONFLICT(operacion_id, conductor_id) DO UPDATE SET estado = 'ofrecida', expira_en = excluded.expira_en`,
      op,
      c.id,
      c.vehiculo,
    );
  const estadoViaje = (op: string) =>
    uno<{ estado: string; conductor_id: string | null }>(
      'SELECT v.estado, o.conductor_id FROM viajes v JOIN operaciones o ON o.id = v.operacion_id WHERE o.id = ?',
      op,
    );
  return { m, admin, cliente, q, uno, pedir, ofrecer, estadoViaje };
}

describe('C-UN-VIAJE-UN-CONDUCTOR · el primero que lo agarra se queda con él', () => {
  it('cinco conductores aceptan en el mismo instante: UNO solo gana, los demás reciben «ya lo tomó otro»', async () => {
    const e = await escenario();
    const op = (await e.pedir()).datos.viaje.id as string;
    const conductores = [];
    for (let i = 0; i < 5; i++) conductores.push(await conductorDeMoto(e.m, ORIGEN, ZONA));
    for (const c of conductores) await e.ofrecer(op, c);
    const estados = await Promise.all(conductores.map((c) => c.paso(op, 'aceptar')));
    expect(estados.filter((s) => s === 200)).toHaveLength(1);
    expect(estados.filter((s) => s === 409)).toHaveLength(4);
    const ganador = conductores[estados.indexOf(200)];
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: ganador?.id });
    const abiertas = await e.uno<{ n: number }>(
      'SELECT COUNT(*) AS n FROM asignaciones_operacion WHERE operacion_id = ? AND fin IS NULL',
      op,
    );
    expect(Number(abiertas?.n)).toBe(1);
    // Las ofertas de los demás quedan cerradas: ninguna sigue «ofrecida» (nadie puede tocarla otra vez).
    const vivas = await e.uno<{ n: number }>(
      "SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
      op,
    );
    expect(Number(vivas?.n)).toBe(0);
    // Quien perdió, tocando otra vez, sigue recibiendo «no».
    const perdedor = conductores[estados.indexOf(409)];
    expect(perdedor && (await perdedor.paso(op, 'aceptar'))).toBe(409);
    expect(
      Number(
        (
          await e.uno<{ n: number }>(
            'SELECT COUNT(*) AS n FROM asignaciones_operacion WHERE operacion_id = ?',
            op,
          )
        )?.n,
      ),
    ).toBe(1);
  });

  it('el paso viejo del conductor que soltó el viaje NO mueve el viaje del conductor nuevo', async () => {
    const e = await escenario();
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const b = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(await a.paso(op, 'llegue')).toBe(200);
    // A espera en la puerta y suelta el viaje (el botón «soltar» de la espera).
    const suelta = await e.m.crudo(`/datos/conductor/operaciones/${op}/liberar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${a.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'soltar-a-dueno',
      },
      body: JSON.stringify({ motivo: 'conductor_suelta_esperando' }),
    });
    expect(suelta.status).toBe(200);
    await e.ofrecer(op, b);
    expect(await b.paso(op, 'aceptar')).toBe(200);
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: b.id });
    // El «llegué» y el «no se presentó» que A tenía guardados llegan tarde: la sentencia los rechaza
    // aunque la comprobación de la ruta ya hubiera pasado (ventana entre mirar y escribir).
    for (const [desde, hacia] of [
      ['asignado', 'conductor_llego'],
      ['asignado', 'en_curso'],
    ] as const) {
      const cambio = await cambiarEstadoViaje(e.m.DB, {
        operacionId: op,
        desde,
        hacia,
        actor: 'conductor',
        actorId: a.id,
        clave: `paso-viejo-${hacia}`,
      }).catch(() => false);
      expect(cambio).toBe(false);
    }
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: b.id });
    // Un actor «conductor» sin identidad tampoco pasa.
    expect(
      await cambiarEstadoViaje(e.m.DB, {
        operacionId: op,
        desde: 'asignado',
        hacia: 'conductor_llego',
        actor: 'conductor',
        actorId: null,
        clave: 'paso-sin-id',
      }).catch(() => false),
    ).toBe(false);
    // El dueño de verdad sí puede.
    expect(await b.paso(op, 'llegue')).toBe(200);
  });

  it('solo el cliente dueño cancela su viaje en la sentencia (un id ajeno no lo cancela)', async () => {
    const e = await escenario();
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const otroCliente = await e.m.cuenta('cliente', 'Pasajero Dos');
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(
      await cambiarEstadoViaje(e.m.DB, {
        operacionId: op,
        desde: 'asignado',
        hacia: 'cancelado',
        actor: 'cliente',
        actorId: otroCliente.id,
        clave: 'cancelar-ajeno',
      }).catch(() => false),
    ).toBe(false);
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: a.id });
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · «no se presentó» en un viaje que ya tuvo otro conductor', () => {
  async function viajeSoltadoYReofrecido(e: Awaited<ReturnType<typeof escenario>>) {
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const b = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(await a.paso(op, 'llegue')).toBe(200);
    const suelta = await e.m.crudo(`/datos/conductor/operaciones/${op}/liberar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${a.token}`,
        'content-type': 'application/json',
        'idempotency-key': 'soltar-a-reofrecido',
      },
      body: JSON.stringify({ motivo: 'conductor_suelta_esperando' }),
    });
    expect(suelta.status).toBe(200);
    await e.ofrecer(op, b);
    expect(await b.paso(op, 'aceptar')).toBe(200);
    expect(await b.paso(op, 'llegue')).toBe(200);
    await e.q(
      "UPDATE viajes SET llego_en = datetime('now', '-420 seconds') WHERE operacion_id = ?",
      op,
    );
    return { a, b, op };
  }

  it('el viaje se cierra y el conductor queda libre, pero el cargo NO sale solo: queda en revisión', async () => {
    const e = await escenario();
    const { b, op } = await viajeSoltadoYReofrecido(e);
    expect(await b.paso(op, 'no-se-presento')).toBe(200);
    expect((await e.estadoViaje(op))?.estado).toBe('no_show');
    expect(
      await e.uno('SELECT 1 AS hay FROM deudas_pasajero WHERE operacion_id = ?', op),
    ).toBeNull();
    expect(
      await e.uno(
        'SELECT cargo_estado, cargo_motivo FROM llegadas_viaje WHERE operacion_id = ?',
        op,
      ),
    ).toMatchObject({ cargo_estado: 'revision', cargo_motivo: 'no_se_presento' });
    // Y la alerta del equipo dice por qué.
    const alerta = await e.uno<{ detalle: string }>(
      // C-CREDITO-SOLO-GRAVES: el viaje reofrecido lleva su propio tipo (es la señal grave).
      "SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'cargo_reofrecido'",
      op,
    );
    expect(alerta?.detalle).toContain('antes tuvo otro conductor');
  });

  it('C-CREDITO-SOLO-GRAVES: reofrecido y además con «Llegué» lejos sigue anotado como reofrecido (la señal grave no se esconde tras un aviso)', async () => {
    const e = await escenario();
    const { b, op } = await viajeSoltadoYReofrecido(e);
    await e.q(
      `INSERT INTO llegadas_viaje (operacion_id, lejos) VALUES (?, 1)
       ON CONFLICT(operacion_id) DO UPDATE SET lejos = 1`,
      op,
    );
    expect(await b.paso(op, 'no-se-presento')).toBe(200);
    const alertas = await e.m.DB.prepare(
      "SELECT tipo FROM alertas_regalo WHERE operacion_id = ? AND tipo LIKE 'cargo_%'",
    )
      .bind(op)
      .all<{ tipo: string }>();
    expect(alertas.results.map((a) => a.tipo)).toEqual(['cargo_reofrecido']);
  });

  it('control: sin conductor anterior, «no se presentó» cobra como siempre', async () => {
    const e = await escenario();
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(await a.paso(op, 'llegue')).toBe(200);
    await e.q(
      "UPDATE viajes SET llego_en = datetime('now', '-420 seconds') WHERE operacion_id = ?",
      op,
    );
    expect(await a.paso(op, 'no-se-presento')).toBe(200);
    expect(
      await e.uno('SELECT motivo FROM deudas_pasajero WHERE operacion_id = ?', op),
    ).toMatchObject({
      motivo: 'no_se_presento',
    });
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · anular el cargo y devolver el dinero (ruta del equipo)', () => {
  /** Lo que le pasó a Jhonatan: «no se presentó» cobrado, y la deuda cobrada en mano en el viaje siguiente. */
  async function deudaCobradaEnMano(e: Awaited<ReturnType<typeof escenario>>) {
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op1 = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op1, a);
    expect(await a.paso(op1, 'aceptar')).toBe(200);
    expect(await a.paso(op1, 'llegue')).toBe(200);
    await e.q(
      "UPDATE viajes SET llego_en = datetime('now', '-420 seconds') WHERE operacion_id = ?",
      op1,
    );
    expect(await a.paso(op1, 'no-se-presento')).toBe(200);
    const deuda = await e.uno<{ id: string; monto: number }>(
      'SELECT id, monto FROM deudas_pasajero WHERE operacion_id = ?',
      op1,
    );
    expect(deuda?.monto).toBe(200);
    // Viaje siguiente con el mismo conductor: la deuda queda como la dejaba el cobro en mano de antes.
    const op2 = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op2, a);
    expect(await a.paso(op2, 'aceptar')).toBe(200);
    expect(await a.paso(op2, 'llegue')).toBe(200);
    const pin = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
      .viaje.pin;
    expect(await a.paso(op2, 'iniciar', { pin })).toBe(200);
    expect(await a.paso(op2, 'terminar')).toBe(200);
    const deudaId = deuda?.id as string;
    await cobrarDeudaComoAntes(e.m.DB, { deudaId, operacionId: op2, conductorId: a.id });
    return { a, deudaId };
  }
  const anular = (e: Awaited<ReturnType<typeof escenario>>, id: string, cuerpo: object) =>
    e.m.llamar('POST', `/datos/admin/deudas-pasajero/${id}/anular`, cuerpo, e.admin.token);
  const neto = async (e: Awaited<ReturnType<typeof escenario>>, conductor: string) =>
    Number(
      (
        await e.uno<{ s: number }>(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ? AND referencia LIKE 'deuda-viaje:%'",
          conductor,
        )
      )?.s,
    );

  it('C-ORIGEN-ANULACION: la devolución dice su origen y el cargo original sigue igual; el saldo suma bien', async () => {
    const e = await escenario();
    const { a, deudaId } = await deudaCobradaEnMano(e);
    const billetera = async () =>
      (await e.m.llamar('GET', '/datos/billetera', undefined, a.token)).datos as {
        saldo: number;
        movimientos: { monto: number; origen: string | null; concepto: string }[];
      };
    const antes = await billetera();
    expect((await anular(e, deudaId, { motivo: 'Viaje reofrecido (prueba)' })).estado).toBe(200);
    const despues = await billetera();
    const deDeuda = despues.movimientos.filter((m) => m.monto === 200 || m.monto === -200);
    expect(deDeuda.map((m) => [m.monto, m.origen]).sort()).toEqual([
      [-200, 'cancelacion_cobrada'],
      [200, 'anulacion_cancelacion'],
    ]);
    // El cargo y su anulación se cancelan: el saldo vuelve a lo de antes del cargo, nada más.
    expect(despues.saldo - antes.saldo).toBe(200);
    expect(await neto(e, a.id)).toBe(0);
  });

  it('perdona la deuda, le devuelve al conductor su descuento y al pasajero su saldo; una sola vez', async () => {
    const e = await escenario();
    const { a, deudaId } = await deudaCobradaEnMano(e);
    expect(await neto(e, a.id)).toBe(-200);
    const antesSaldo = await e.uno<{ s: number }>(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ?',
      e.cliente.id,
    );
    const r = await anular(e, deudaId, {
      motivo: 'Viaje reofrecido tras soltarlo el primer conductor (17 dic)',
      devolverAlPasajero: true,
    });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({
      repetida: false,
      devueltoAlConductor: 200,
      devueltoAlPasajero: 200,
    });
    expect(await e.uno('SELECT estado FROM deudas_pasajero WHERE id = ?', deudaId)).toEqual({
      estado: 'perdonada',
    });
    expect(await neto(e, a.id)).toBe(0);
    const despuesSaldo = await e.uno<{ s: number }>(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ?',
      e.cliente.id,
    );
    expect(Number(despuesSaldo?.s) - Number(antesSaldo?.s)).toBe(200);
    // Divoox deshace lo que había recuperado del conductor.
    const libro = await e.uno<{ s: number }>(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE referencia LIKE ?',
      `deuda-viaje:${deudaId}:%`,
    );
    expect(Number(libro?.s)).toBe(0);
    // Queda en la auditoría con su motivo.
    const aud = await e.uno<{ despues_json: string }>(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'deuda_pasajero_anulada' AND objeto = ?",
      `deuda:${deudaId}`,
    );
    expect(aud?.despues_json).toContain('reofrecido');
    // Repetirla no devuelve nada otra vez.
    const otra = await anular(e, deudaId, {
      motivo: 'Viaje reofrecido tras soltarlo el primer conductor (17 dic)',
      devolverAlPasajero: true,
    });
    expect(otra.datos).toMatchObject({
      repetida: true,
      devueltoAlConductor: 0,
      devueltoAlPasajero: 0,
    });
    expect(await neto(e, a.id)).toBe(0);
    const final = await e.uno<{ s: number }>(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ?',
      e.cliente.id,
    );
    expect(Number(final?.s) - Number(antesSaldo?.s)).toBe(200);
  });

  it('el tablero lista cada cargo con su estado, de ahí sale el botón; tras anular sale «perdonada»', async () => {
    const e = await escenario();
    const { deudaId } = await deudaCobradaEnMano(e);
    const lista = async () =>
      (
        (await e.m.llamar('GET', '/datos/admin/cancelaciones-viaje', undefined, e.admin.token))
          .datos as { deudas: { id: string; estado: string; monto: number; cliente: string }[] }
      ).deudas;
    const antes = (await lista()).find((x) => x.id === deudaId);
    expect(antes).toMatchObject({ estado: 'cobrada', monto: 200 });
    await anular(e, deudaId, {
      motivo: 'Viaje reofrecido tras soltarlo el primer conductor (17 dic)',
      devolverAlPasajero: true,
    });
    expect((await lista()).find((x) => x.id === deudaId)?.estado).toBe('perdonada');
  });

  it('una deuda pendiente solo se perdona: el pasajero ya no la debe ni se suma a su próximo viaje', async () => {
    const e = await escenario();
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(await a.paso(op, 'llegue')).toBe(200);
    await e.q(
      "UPDATE viajes SET llego_en = datetime('now', '-420 seconds') WHERE operacion_id = ?",
      op,
    );
    expect(await a.paso(op, 'no-se-presento')).toBe(200);
    const deuda = await e.uno<{ id: string }>(
      'SELECT id FROM deudas_pasajero WHERE operacion_id = ?',
      op,
    );
    const r = await anular(e, deuda?.id as string, {
      motivo: 'Cargo que no le correspondía al pasajero',
      devolverAlPasajero: true,
    });
    expect(r.datos).toMatchObject({ devueltoAlConductor: 0, devueltoAlPasajero: 0 });
    expect(await e.uno('SELECT estado FROM deudas_pasajero WHERE id = ?', deuda?.id)).toEqual({
      estado: 'perdonada',
    });
    expect(
      await e.uno(
        'SELECT 1 AS hay FROM saldo_cliente_movimientos WHERE cliente_id = ?',
        e.cliente.id,
      ),
    ).toBeNull();
  });

  it('«quitar todos los pendientes» deja a todos en cero, sin strikes, y repetirlo no hace nada más', async () => {
    const e = await escenario();
    const a = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, a);
    expect(await a.paso(op, 'aceptar')).toBe(200);
    expect(await a.paso(op, 'llegue')).toBe(200);
    await e.q(
      "UPDATE viajes SET llego_en = datetime('now', '-420 seconds') WHERE operacion_id = ?",
      op,
    );
    expect(await a.paso(op, 'no-se-presento')).toBe(200);
    const strikes = () =>
      e.uno<{ n: number }>(
        "SELECT COUNT(*) AS n FROM deudas_pasajero WHERE cliente_id = ? AND estado <> 'perdonada'",
        e.cliente.id,
      );
    expect((await strikes())?.n).toBe(1);
    const lote = (alcance: string, motivo = 'Quitamos las sanciones, estamos empezando') =>
      e.m.llamar(
        'POST',
        '/datos/admin/deudas-pasajero/anular-todas',
        { alcance, motivo },
        e.admin.token,
      );
    const r = await lote('pendientes');
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ alcance: 'pendientes', anuladas: 1, fallidas: [] });
    expect((await strikes())?.n).toBe(0);
    expect(
      await e.uno("SELECT 1 AS hay FROM deudas_pasajero WHERE estado = 'pendiente'"),
    ).toBeNull();
    expect((await lote('pendientes')).datos).toMatchObject({ anuladas: 0 });
    // Pide motivo y solo el equipo puede.
    expect((await lote('pendientes', 'corto')).estado).toBe(400);
    expect(
      (
        await e.m.llamar(
          'POST',
          '/datos/admin/deudas-pasajero/anular-todas',
          { alcance: 'pendientes', motivo: 'Quitamos las sanciones, estamos empezando' },
          e.cliente.token,
        )
      ).estado,
    ).toBeGreaterThanOrEqual(401);
  });

  it('«anular y devolver todos los cobrados» devuelve cada uno al pasajero como Saldo Divoox, una sola vez', async () => {
    const e = await escenario();
    const { a, deudaId } = await deudaCobradaEnMano(e);
    const saldo = async () =>
      Number(
        (
          await e.uno<{ s: number }>(
            'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ?',
            e.cliente.id,
          )
        )?.s,
      );
    const antes = await saldo();
    const llamar = () =>
      e.m.llamar(
        'POST',
        '/datos/admin/deudas-pasajero/anular-todas',
        { alcance: 'cobradas', motivo: 'Quitamos las sanciones, estamos empezando' },
        e.admin.token,
      );
    const r = await llamar();
    expect(r.datos).toMatchObject({
      alcance: 'cobradas',
      anuladas: 1,
      devueltoAlPasajero: 200,
      devueltoAlConductor: 200,
      fallidas: [],
    });
    expect(await saldo()).toBe(antes + 200);
    expect(await neto(e, a.id)).toBe(0);
    expect(await e.uno('SELECT estado FROM deudas_pasajero WHERE id = ?', deudaId)).toEqual({
      estado: 'perdonada',
    });
    expect((await llamar()).datos).toMatchObject({ anuladas: 0, devueltoAlPasajero: 0 });
    expect(await saldo()).toBe(antes + 200);
  });

  it('pide un motivo escrito y solo la puede usar el equipo', async () => {
    const e = await escenario();
    const { deudaId } = await deudaCobradaEnMano(e);
    expect((await anular(e, deudaId, { motivo: 'corto' })).estado).toBe(400);
    const cliente = await e.m.llamar(
      'POST',
      `/datos/admin/deudas-pasajero/${deudaId}/anular`,
      { motivo: 'Intento de un cliente de borrar su deuda' },
      e.cliente.token,
    );
    expect([401, 403]).toContain(cliente.estado);
    expect(await e.uno('SELECT estado FROM deudas_pasajero WHERE id = ?', deudaId)).toEqual({
      estado: 'cobrada',
    });
  });
});

describe('C-UN-VIAJE-UN-CONDUCTOR · si dos aceptan casi a la vez, no gana a ciegas el más rápido', () => {
  // Regla de Richard (17 dic 2026): 1) el que está a menos minutos de la recogida; 2) si llegan igual,
  // el de menos carreras hoy; 3) si siguen empatados, el azar. Ventana corta; sin competencia no espera.
  const ponerEn = (e: Awaited<ReturnType<typeof escenario>>, id: string, km: number) =>
    e.q(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      ORIGEN.lat + km / 111,
      ORIGEN.lng,
      id,
    );

  it('gana el más cercano aunque toque Aceptar después; el que pierde queda «retirada», no «rechazada»', async () => {
    const e = await escenario();
    const lejos = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const cerca = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await ponerEn(e, lejos.id, 4);
    await ponerEn(e, cerca.id, 0.4);
    await e.ofrecer(op, lejos);
    await e.ofrecer(op, cerca);
    // El lejano toca primero (por milisegundos): no le sirve.
    const lejano = lejos.paso(op, 'aceptar');
    await new Promise((r) => setTimeout(r, 60));
    const cercano = cerca.paso(op, 'aceptar');
    expect(await Promise.all([lejano, cercano])).toEqual([409, 200]);
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: cerca.id });
    expect(
      await e.uno(
        'SELECT estado FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
        op,
        lejos.id,
      ),
    ).toEqual({ estado: 'retirada' });
  });

  it('con la misma distancia gana el que lleva menos carreras hoy (aunque toque después)', async () => {
    const e = await escenario();
    const ocupado = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const libre = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    for (const c of [ocupado, libre]) await ponerEn(e, c.id, 1);
    // `ocupado` ya hizo una carrera hoy.
    await e.q(
      `INSERT INTO asignaciones_operacion (operacion_id, conductor_id, vehiculo_id, clave, inicio, fin, resultado)
       VALUES (?, ?, ?, 'carrera-de-hoy', datetime('now', '-1 seconds'), datetime('now'), 'completada')`,
      op,
      ocupado.id,
      ocupado.vehiculo,
    );
    await e.ofrecer(op, ocupado);
    await e.ofrecer(op, libre);
    const a = ocupado.paso(op, 'aceptar');
    await new Promise((r) => setTimeout(r, 60));
    const b = libre.paso(op, 'aceptar');
    expect(await Promise.all([a, b])).toEqual([409, 200]);
    expect(await e.estadoViaje(op)).toEqual({ estado: 'asignado', conductor_id: libre.id });
  });

  it('sin competencia no hay espera ni duelo: acepta al instante y no deja marca de intento', async () => {
    const e = await escenario();
    const solo = await conductorDeMoto(e.m, ORIGEN, ZONA);
    const op = (await e.pedir()).datos.viaje.id as string;
    await e.ofrecer(op, solo);
    const antes = Date.now();
    expect(await solo.paso(op, 'aceptar')).toBe(200);
    expect(Date.now() - antes).toBeLessThan(VENTANA_ACEPTACION_MS);
    expect(
      await e.uno(
        'SELECT COUNT(*) AS n FROM eventos_operacion WHERE tipo = ?',
        TIPO_INTENTO_ACEPTAR,
      ),
    ).toEqual({ n: 0 });
  });

  it('el orden de desempate: minutos, luego carreras de hoy, luego azar (fijo, nunca a ciegas por el reloj)', () => {
    const base = { ts: 1, etaMin: 5, hoy: 2, azar: 0.5 };
    const i = (conductorId: string, p: Partial<Intento>): Intento => ({
      ...base,
      conductorId,
      ...p,
    });
    // Más cerca gana aunque tenga más carreras y haya tocado último.
    expect(
      elegirGanador([i('a', { etaMin: 9, hoy: 0, ts: 1 }), i('b', { etaMin: 4, hoy: 9, ts: 999 })]),
    ).toBe('b');
    // Misma distancia: menos carreras.
    expect(elegirGanador([i('a', { hoy: 3 }), i('b', { hoy: 1 })])).toBe('b');
    // Mismo todo: el azar guardado de cada uno decide, igual para todos los que lo lean.
    expect(elegirGanador([i('a', { azar: 0.9 }), i('b', { azar: 0.1 })])).toBe('b');
    expect(elegirGanador([i('b', { azar: 0.1 }), i('a', { azar: 0.9 })])).toBe('b');
    expect(elegirGanador([])).toBeNull();
    expect(minutosHastaRecogida(0.4)).toBe(1);
    expect(minutosHastaRecogida(2.8)).toBe(7);
    expect(minutosHastaRecogida(Number.NaN)).toBeGreaterThan(1000);
  });
});
