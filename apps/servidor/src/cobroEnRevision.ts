import { nuevoId } from './cripto';
import type { Env } from './env';
import { cobrarReservaViaje, devolverComisionRechazada } from './finanzas/conductor';
import { reembolsoConfirmado } from './reembolsoStripe';
import { alerta, medirViajeReal, resolverRegaloDelViaje } from './regalosDivoox';
import { resolverSaldoDelViaje } from './saldoCliente';
import { crearStripe } from './stripe';
import { ErrorDatos } from './validar';
import { type MotivoRevision, detalleRevision, evaluarCobroViaje } from './viajeReal';
import { devolverDeudasDelViaje } from './cancelacionCredito';
import { confirmarInvitada, devolverInvitada } from './fundador';
import { acreditarPuntos } from './puntos';
import { capturarCobroViaje, soltarCobroViaje } from './viajesCobro';
import { DIAS_AUTORIZACION_TARJETA, cobroRetenido } from './cobroRetenido';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, devolución del revisor) — todos los países, viajes de
 * pasajeros. El cobro que no sale solo. El conductor siempre puede iniciar y terminar; lo que espera es
 * el dinero: la tarjeta no se captura, no se le acredita al conductor y la comisión sigue apartada hasta
 * que una persona del equipo apruebe o rechace. Es UNA decisión por viaje: mueve juntos la tarjeta, el
 * Saldo Divoox, el regalo y la comisión, y mientras espera nada de eso se resuelve en otra pantalla.
 */

/** Deja el cobro en revisión y avisa al equipo. Una sola vez por viaje. */
async function retenerCobro(
  db: D1Database,
  operacionId: string,
  motivos: MotivoRevision[],
  detalle: string,
): Promise<boolean> {
  const f = await db
    .prepare(
      `INSERT OR IGNORE INTO cobros_viaje_revision
         (operacion_id, cliente_id, conductor_id, metodo_pago, monto, moneda, motivos, detalle)
       SELECT o.id, o.cliente_id, o.conductor_id, v.metodo_pago,
              COALESCE(v.total_final_centavos, q.total, 0), COALESCE(q.moneda, 'USD'), ?2, ?3
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.id = ?1 AND o.conductor_id IS NOT NULL
       RETURNING cliente_id, conductor_id`,
    )
    .bind(operacionId, JSON.stringify(motivos), detalle)
    .first<{ cliente_id: string; conductor_id: string }>();
  if (!f) return false;
  // La revisión ya quedó guardada: si la alerta falla, el viaje no se cae por eso.
  await alerta(db, {
    tipo: 'cobro_viaje_en_revision',
    operacionId,
    clienteId: f.cliente_id,
    conductorId: f.conductor_id,
    detalle: `El cobro de este viaje espera la revisión del equipo. ${detalle}`,
  }).catch((e: unknown) => console.error('cobro en revisión: alerta', operacionId, e));
  return true;
}

/**
 * Al cerrar la cuenta de un viaje: ¿el cobro sale solo? Se decide una vez, antes de cobrar nada. Si algo
 * falla aquí, «terminar» falla y se reintenta: nunca se cobra por no haber podido mirar.
 */
export async function revisarCobroAlTerminar(
  db: D1Database,
  p: { operacionId: string; conductorId: string },
): Promise<boolean> {
  const v = await db
    .prepare(
      `SELECT o.tipo_operacion, v.total_final_centavos,
              (SELECT r.estado FROM cobros_viaje_revision r WHERE r.operacion_id = o.id) AS revision
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(p.operacionId)
    .first<{
      tipo_operacion: string;
      total_final_centavos: number | null;
      revision: string | null;
    }>();
  if (!v || v.tipo_operacion !== 'viaje_pasajero') return false;
  if (v.revision) return v.revision !== 'aprobado';
  // La cuenta ya se cerró sin revisión (un «terminar» repetido).
  if (v.total_final_centavos != null) return false;
  const medida = await medirViajeReal(db, { ...p, alTerminar: false });
  const motivos = medida ? evaluarCobroViaje(medida.medidas) : [];
  if (!medida || !motivos.length) return false;
  await retenerCobro(db, p.operacionId, motivos, detalleRevision(motivos, medida.medidas));
  return cobroRetenido(db, p.operacionId);
}

/**
 * Se carga al usarla: importarla arriba cierra un círculo (referidos → rutas → reloj → aquí) y el reloj
 * arrancaba sin el presupuesto de una tarea (`reloj.test.ts` lo frena).
 */
const premios = () => import('./viajeParaPremios');

/** El pasajero avisó que no iba con el viaje ya terminado: el cobro pasa a revisión del equipo. */
export async function revisarCobroTrasReporte(db: D1Database, operacionId: string) {
  const nuevo = await retenerCobro(
    db,
    operacionId,
    ['pasajero_no_abordo'],
    'El pasajero avisó desde su app que no iba en el vehículo, con el viaje ya terminado.',
  );
  if (nuevo)
    await premios()
      .then((x) => x.descontarViajeDeRegalos(db, operacionId))
      .catch((e: unknown) =>
        console.error('cobro en revisión: el viaje sigue contado en los regalos', operacionId, e),
      );
}

type FilaCobro = {
  operacion_id: string;
  metodo_pago: string;
  monto: number;
  moneda: string;
  motivos: string;
  detalle: string;
  estado: string;
  nota: string;
  creado_en: string;
  resuelto_en: string | null;
  decision: string | null;
  cobro: string | null;
  /** Lo que la tarjeta cobró o puede cobrar (nunca más de lo autorizado). */
  tope_tarjeta: number | null;
  deudas: number;
  dias_autorizacion: number | null;
  saldo: number | null;
  saldo_estado: string | null;
  regalo: number | null;
  regalo_estado: string | null;
  invitada: number | null;
  respuesta: string | null;
  cliente: string | null;
  conductor: string | null;
  resolvio: string | null;
  ciudad: string | null;
};

function partesDelPago(r: FilaCobro) {
  const saldo = Number(r.saldo ?? 0);
  const regalo = Number(r.regalo ?? 0);
  const resto = Math.max(0, Number(r.monto) - saldo - regalo - Number(r.invitada ?? 0));
  const tarjeta = r.metodo_pago === 'tarjeta';
  return {
    tarjeta: tarjeta ? Math.min(resto, Number(r.tope_tarjeta ?? resto)) : 0,
    saldo,
    regalo,
    enMano: tarjeta ? 0 : resto,
  };
}

/** Los cobros de viajes en revisión (lo pendiente primero) y lo resuelto en los últimos 30 días. */
export async function cobrosEnRevision(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.operacion_id, r.metodo_pago, r.monto, r.moneda, r.motivos, r.detalle, r.estado, r.nota,
              r.creado_en, r.resuelto_en, r.decision, cv.estado AS cobro,
              COALESCE(cv.capturado, cv.autorizado) AS tope_tarjeta,
              (SELECT COALESCE(SUM(d.monto), 0) FROM deudas_pasajero d WHERE d.cobrada_en = r.operacion_id) AS deudas,
              julianday(cv.creado_en, '+${DIAS_AUTORIZACION_TARJETA} days') - julianday('now') AS dias_autorizacion,
              us.monto AS saldo, us.estado AS saldo_estado, rg.monto AS regalo, rg.estado AS regalo_estado,
              fv.cubre AS invitada, i.precio_estado AS respuesta,
              cli.nombre AS cliente, con.nombre AS conductor, eq.nombre AS resolvio, z.nombre AS ciudad
         FROM cobros_viaje_revision r
         JOIN operaciones o ON o.id = r.operacion_id
         LEFT JOIN zonas z ON z.id = o.zona_id
         LEFT JOIN cobros_viaje cv ON cv.operacion_id = r.operacion_id
         LEFT JOIN usos_saldo_divoox us ON us.operacion_id = r.operacion_id AND us.estado <> 'liberado'
         LEFT JOIN usos_cupon_divoox rg ON rg.operacion_id = r.operacion_id AND rg.estado <> 'liberado'
         LEFT JOIN fundador_viajes fv ON fv.operacion_id = r.operacion_id AND fv.estado <> 'liberado'
         LEFT JOIN inicios_viaje i ON i.operacion_id = r.operacion_id
         LEFT JOIN usuarios cli ON cli.id = r.cliente_id LEFT JOIN usuarios con ON con.id = r.conductor_id
         LEFT JOIN usuarios eq ON eq.id = r.resuelto_por
        WHERE r.estado = 'pendiente' OR r.creado_en > datetime('now', '-30 days')
        -- Lo que espera, del más viejo al más nuevo (la autorización de la tarjeta vence); lo resuelto, al revés.
        ORDER BY (r.estado = 'pendiente') DESC,
                 CASE WHEN r.estado = 'pendiente' THEN r.creado_en END ASC, r.creado_en DESC LIMIT 100`,
    )
    .all<FilaCobro>();
  return results.map((r) => ({
    id: r.operacion_id,
    metodo: r.metodo_pago,
    monto: Number(r.monto),
    moneda: r.moneda,
    motivos: JSON.parse(r.motivos) as MotivoRevision[],
    detalle: r.detalle,
    estado: r.estado as 'pendiente' | 'aprobado' | 'rechazado',
    nota: r.nota,
    creadoEn: r.creado_en,
    resueltoEn: r.resuelto_en,
    /** Con qué se pagó, en centavos (lo que falte lo pagó en mano). */
    partes: partesDelPago(r),
    /** Una cancelación anterior que se sumó a este viaje: rechazar la deja pendiente otra vez. */
    deudaAnterior: Number(r.deudas),
    /** Se empezó a rechazar y no terminó: ya no se puede aprobar, solo terminar el rechazo. */
    rechazoSinTerminar: r.estado === 'pendiente' && r.decision === 'rechazar',
    /** El conductor ya recibió ese dinero cuando llegó el aviso: rechazar lo saca de sus ganancias. */
    yaCobrado:
      r.cobro === 'capturado' || r.saldo_estado === 'cobrado' || r.regalo_estado === 'cobrado',
    /** Días que le quedan a la autorización de la tarjeta sin cobrar (0 o menos: ya pudo vencer). */
    diasAutorizacion:
      r.metodo_pago === 'tarjeta' && r.cobro === 'autorizado' && r.dias_autorizacion != null
        ? Math.floor(Number(r.dias_autorizacion))
        : null,
    /** Contestó «Sí, voy en el viaje» (si está en revisión, lo dijo después de terminar). */
    pasajeroConfirmo: r.respuesta === 'aceptado',
    cliente: (r.cliente ?? '').split(' ')[0] ?? '',
    conductor: r.conductor ?? '',
    resolvio: r.resolvio,
    ciudad: r.ciudad,
  }));
}

/** Minutos que una decisión en marcha bloquea a las demás; si el proceso se cayó, después se retoma. */
const MINUTOS_DECIDIENDO = 5;
const YA_REVISADO = 'Este cobro ya fue revisado. Actualiza la pantalla.';
const OTRO_DECIDE =
  'Alguien del equipo está resolviendo este cobro ahora. Espera unos minutos y actualiza la pantalla.';
const RECHAZO_EMPEZADO =
  'El cobro de este viaje ya se empezó a devolver al pasajero, así que no se puede aprobar. Toca «Rechazar» otra vez para terminar.';

/**
 * El equipo resuelve el cobro, todo junto. Aprobado: el conductor recibe lo suyo (tarjeta capturada, Saldo
 * Divoox y regalo liberados) y se cobra la comisión. Rechazado: la tarjeta se suelta o se devuelve, el saldo
 * vuelve al pasajero, el regalo al presupuesto, lo que el conductor ya hubiera recibido sale de sus
 * ganancias, la deuda anterior del pasajero vuelve a quedar pendiente y la comisión vuelve a su saldo.
 *
 * El viaje sigue «pendiente» hasta que TODO se movió: si algo falla o el proceso se cae, se repite la
 * misma decisión y cada paso mueve solo lo que falte. Una aprobación a medias se puede terminar o
 * rechazar (rechazar deshace lo hecho); un rechazo empezado solo se puede terminar.
 */
export async function resolverCobroEnRevision(
  env: Env,
  db: D1Database,
  p: { operacionId: string; aprobar: boolean; autorId: string; nota: string },
) {
  const decision = p.aprobar ? 'aprobar' : 'rechazar';
  const antes = await db
    .prepare('SELECT estado, decision FROM cobros_viaje_revision WHERE operacion_id = ?')
    .bind(p.operacionId)
    .first<{ estado: string; decision: string | null }>();
  if (antes?.estado !== 'pendiente') throw new ErrorDatos(YA_REVISADO, undefined, 409);
  if (p.aprobar && antes.decision === 'rechazar')
    throw new ErrorDatos(RECHAZO_EMPEZADO, undefined, 409);
  const r = await db
    .prepare(
      `UPDATE cobros_viaje_revision SET decision = ?1, decidiendo_en = datetime('now')
        WHERE operacion_id = ?2 AND estado = 'pendiente' AND decision IS ?3
          AND (decidiendo_en IS NULL OR decidiendo_en < datetime('now', '-${MINUTOS_DECIDIENDO} minutes'))
       RETURNING conductor_id, cliente_id, monto, moneda, metodo_pago`,
    )
    .bind(decision, p.operacionId, antes.decision)
    .first<{
      conductor_id: string;
      cliente_id: string;
      monto: number;
      moneda: string;
      metodo_pago: string;
    }>();
  if (!r) throw new ErrorDatos(OTRO_DECIDE, undefined, 409);
  let tarjetaMovida = false;
  try {
    // Primero lo que puede fallar por fuera (la tarjeta); después lo de adentro.
    if (p.aprobar) {
      if (r.metodo_pago === 'tarjeta') await cobrarTarjetaAprobada(env, db, p.operacionId, r);
      await resolverSaldoDelViaje(db, p);
      await resolverRegaloDelViaje(db, p);
      await cobrarReservaViaje(db, p.operacionId, r.conductor_id);
    } else {
      const repetido = antes.decision === 'rechazar';
      await soltarTarjeta(env, db, p.operacionId);
      await devolverCobrado(env, db, p.operacionId, r.conductor_id, repetido);
      tarjetaMovida = true;
      await resolverSaldoDelViaje(db, p);
      await resolverRegaloDelViaje(db, p);
      await devolverDeudasDelViaje(db, { ...p, conductorId: r.conductor_id });
      await devolverComisionRechazada(db, p.operacionId, r.conductor_id);
      await devolverInvitada(db, p.operacionId, r.conductor_id);
      await (await premios()).descontarViajeDePremios(db, p.operacionId);
    }
    const fin = await db
      .prepare(
        `UPDATE cobros_viaje_revision SET estado = ?, nota = ?, resuelto_por = ?, resuelto_en = datetime('now'),
                decidiendo_en = NULL
          WHERE operacion_id = ? AND estado = 'pendiente' AND decision = ?`,
      )
      .bind(
        p.aprobar ? 'aprobado' : 'rechazado',
        p.nota.slice(0, 200),
        p.autorId,
        p.operacionId,
        decision,
      )
      .run();
    if (!fin.meta.changes) throw new ErrorDatos(YA_REVISADO, undefined, 409);
  } catch (e) {
    // Sigue pendiente y se puede repetir ya mismo. Un rechazo empezado se queda como rechazo, salvo que Stripe
    // haya dicho que no a la primera (sin duda de red): ahí no se movió nada y se puede decidir de nuevo.
    const nadaSeMovio =
      p.aprobar ||
      (!antes.decision && !tarjetaMovida && e instanceof ErrorDatos && e.estado === 409);
    await db
      .prepare(
        `UPDATE cobros_viaje_revision SET decidiendo_en = NULL,
                decision = CASE WHEN ? = 1 THEN NULL ELSE decision END
          WHERE operacion_id = ? AND estado = 'pendiente' AND decision = ?`,
      )
      .bind(nadaSeMovio ? 1 : 0, p.operacionId, decision)
      .run();
    throw e;
  }
  // La comisión devuelta deja de dar puntos (los de los premios del conductor). El dinero ya está cerrado: si
  // esto falla se anota, y la próxima cuenta de puntos lo corrige sola.
  if (p.aprobar) {
    // Recién ahora el viaje cuenta para los premios (cada pieza lo cuenta una sola vez).
    await confirmarInvitada(db, p.operacionId).catch((e: unknown) =>
      console.error('cobro en revisión: puntos de la carrera invitada', p.operacionId, e),
    );
    const { contarViajeParaPremios } = await premios();
    await contarViajeParaPremios(env, db, {
      operacionId: p.operacionId,
      conductorId: r.conductor_id,
    });
  } else
    await acreditarPuntos(db, r.conductor_id).catch((e: unknown) =>
      console.error('cobro en revisión: puntos sin recontar', p.operacionId, String(e)),
    );
  return { ...r, monto: Number(r.monto) };
}

const TARJETA_VENCIDA =
  'La autorización de la tarjeta venció o se anuló, así que ya no se puede cobrar. Recházalo para cerrar el viaje: la comisión vuelve al conductor. Si el viaje sí se hizo, abre un caso para decidir cómo se le paga.';

/** Captura la tarjeta de un viaje aprobado. Si ya no se puede, dice por qué y qué hacer. */
async function cobrarTarjetaAprobada(
  env: Env,
  db: D1Database,
  operacionId: string,
  r: { conductor_id: string; monto: number },
) {
  const c = await db
    .prepare('SELECT estado FROM cobros_viaje WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ estado: string }>();
  if (c?.estado === 'capturado') return;
  if (c?.estado !== 'autorizado') throw new ErrorDatos(TARJETA_VENCIDA, undefined, 409);
  try {
    await capturarCobroViaje(env, db, operacionId, r.conductor_id, Number(r.monto), true);
  } catch (e) {
    // «Venció o se anuló»: capturarCobroViaje ya se lo preguntó a Stripe.
    if (e instanceof ErrorDatos && e.estado === 409)
      throw new ErrorDatos(TARJETA_VENCIDA, undefined, 409);
    console.error('cobro en revisión: la tarjeta', operacionId, e);
    throw new ErrorDatos(
      'No pudimos cobrar la tarjeta en este momento. El cobro sigue por revisar: vuelve a intentarlo en unos minutos.',
      undefined,
      503,
    );
  }
}

const SIN_SOLTAR =
  'No pudimos soltar la tarjeta en este momento. Toca «Rechazar» otra vez en unos minutos.';

/**
 * La autorización sin cobrar de un viaje rechazado. Va ANTES de devolver: si una aprobación cortada sí llegó
 * a cobrar la tarjeta en Stripe, aquí se descubre, queda anotada como cobrada y el paso siguiente la devuelve.
 */
async function soltarTarjeta(env: Env, db: D1Database, operacionId: string) {
  await soltarCobroViaje(env, db, operacionId, 0);
  const abierta = await db
    .prepare(
      "SELECT 1 FROM cobros_viaje WHERE operacion_id = ? AND estado IN ('autorizado', 'pendiente')",
    )
    .bind(operacionId)
    .first();
  if (abierta) throw new ErrorDatos(SIN_SOLTAR, undefined, 503);
}

/** La tarjeta ya cobrada de un viaje rechazado: vuelve entera al pasajero y sale del conductor. */
async function devolverCobrado(
  env: Env,
  db: D1Database,
  operacionId: string,
  conductorId: string,
  /** Ya hubo un intento: la devolución pudo haber salido en Stripe sin quedar anotada aquí. */
  repetido: boolean,
) {
  const ref = `cobro-rechazado:${operacionId}:tarjeta`;
  const c = await db
    .prepare(
      `SELECT stripe_pago, capturado FROM cobros_viaje WHERE operacion_id = ?1 AND estado = 'capturado'
          AND NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?2)`,
    )
    .bind(operacionId, ref)
    .first<{ stripe_pago: string; capturado: number | null }>();
  const monto = Number(c?.capturado ?? 0);
  if (!c || monto <= 0) return;
  const stripe = crearStripe(env.STRIPE_SECRET_KEY);
  if (!stripe) throw new ErrorDatos('No pudimos devolver el pago en este momento.', undefined, 503);
  if (!(repetido && (await yaDevuelto(stripe, c.stripe_pago, operacionId))))
    await reembolsoConfirmado(
      stripe,
      { payment_intent: c.stripe_pago, amount: monto, metadata: { viaje_id: operacionId } },
      `devolver-viaje-${operacionId}`,
    );
  await db
    .prepare(
      `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
       SELECT ?1, ?2, ?3, 'ajuste', ?4 WHERE NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?4)`,
    )
    .bind(nuevoId(), conductorId, -monto, ref)
    .run();
}

/**
 * ¿Stripe ya hizo esta devolución? La clave de idempotencia cubre un reintento de un día; si se retoma más
 * tarde, Stripe diría «ya fue devuelto» y el rechazo no se podría terminar nunca.
 */
async function yaDevuelto(
  stripe: NonNullable<ReturnType<typeof crearStripe>>,
  pago: string,
  operacionId: string,
) {
  const lista = await stripe.get<{
    data?: { status?: string; metadata?: Record<string, string> }[];
  }>(`/refunds?payment_intent=${pago}&limit=20`);
  return (lista.data ?? []).some(
    (x) => x.metadata?.viaje_id === operacionId && x.status !== 'failed' && x.status !== 'canceled',
  );
}
