import {
  MONEDA_SALDO_DIVOOX,
  type MotivoCargaSaldo,
  conceptoDeMotivo,
  formatearMonto,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { ErrorDatos } from './validar';
import { CUENTA_TUMBITE, escribirEnLibro } from './internacional/libro';
import { notificar } from './notificaciones';
import { detalleParaConductor, detalleRevision, type MotivoRevision } from './viajeReal';
import { medirViajeReal } from './regalosDivoox';
import { SIN_COBRO_PENDIENTE, revisionDelCobro } from './cobroRetenido';
import {
  DEVOLVER_TODO,
  SQL_PARTE_DE_USO,
  asegurarLotes,
  detalleSaldo,
  lotesVigentes,
  planDeConsumo,
  prepagoRestante,
  sentenciasCierreLotes,
  sentenciasConsumir,
  sentenciasDevolver,
  avisarVencimientos,
  CLAVE_MIGRACION_LOTES,
  reintentarMigracionLotes,
  vencerLotes,
} from './saldoLotes';
import { continuarCargasMasivas } from './saldoRegalos';

/**
 * C-SALDO-CLIENTE (25 nov 2026, Venezuela; la pieza sirve a todos los países). El Saldo Divoox del
 * pasajero: crédito prepagado en dólares. ÚNICA pieza que escribe `saldo_cliente_movimientos` y
 * `usos_saldo_divoox` (nadie más: lo vigila la prueba del candado).
 *
 * - Entra saldo solo desde el panel (el equipo): carrera de regalo, recarga de regalo o el prepago del
 *   cliente con su referencia. Motivo obligatorio, topes por carga y por día (configurables dentro del
 *   máximo del código) y todo queda en `auditoria_admin`. No hay pasarela de recarga para el cliente.
 * - En un viaje: se APARTA al pedir (sale del saldo en la MISMA sentencia que comprueba que alcanza:
 *   dos pedidos a la vez no gastan el mismo dólar dos veces), se LIBERA entero si el viaje no se hizo y
 *   se COBRA al terminar. Si el total final baja, la diferencia vuelve al saldo; si sube, el saldo no
 *   crece (la diferencia se paga en mano).
 * - Al conductor se le acredita lo cubierto como ganancia (concepto «regalo» de `movimientos`, el mismo
 *   camino del regalo de Divoox) con su fila en el libro contra la cuenta de Divoox, solo si el viaje
 *   fue real (viajeReal.ts); lo dudoso queda «en revisión» para el equipo.
 */

/** Topes de las cargas del equipo, en centavos de dólar. El panel los cambia sin pasar el máximo. */
export type TopesSaldoCliente = {
  /** Lo más que se carga de una vez. */
  porCarga: number;
  /** Lo más que una persona del equipo carga en 24 horas (sumando todos los clientes). */
  porDiaEquipo: number;
  /** Lo más que recibe un mismo cliente en 24 horas. */
  porDiaCliente: number;
};
export const TOPES_SALDO_CLIENTE_INICIALES: TopesSaldoCliente = {
  porCarga: 2_000,
  porDiaEquipo: 20_000,
  porDiaCliente: 5_000,
};
/** El techo del código: ningún ajuste del panel lo pasa. */
export const TOPES_SALDO_CLIENTE_MAXIMOS: TopesSaldoCliente = {
  porCarga: 10_000,
  porDiaEquipo: 50_000,
  porDiaCliente: 10_000,
};
const CLAVE_TOPES = 'saldo_cliente_topes';

export async function leerTopesSaldoCliente(db: D1Database): Promise<TopesSaldoCliente> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_TOPES)
    .first<{ valor: string }>();
  let guardados: Partial<TopesSaldoCliente> = {};
  try {
    guardados = f ? (JSON.parse(f.valor) as Partial<TopesSaldoCliente>) : {};
  } catch {
    console.error('saldo cliente: topes guardados dañados; se usan los iniciales');
  }
  const uno = (v: unknown, inicial: number, maximo: number) => {
    const n = Number(v);
    return Number.isSafeInteger(n) && n > 0 ? Math.min(n, maximo) : inicial;
  };
  const i = TOPES_SALDO_CLIENTE_INICIALES;
  const m = TOPES_SALDO_CLIENTE_MAXIMOS;
  return {
    porCarga: uno(guardados.porCarga, i.porCarga, m.porCarga),
    porDiaEquipo: uno(guardados.porDiaEquipo, i.porDiaEquipo, m.porDiaEquipo),
    porDiaCliente: uno(guardados.porDiaCliente, i.porDiaCliente, m.porDiaCliente),
  };
}

export async function guardarTopesSaldoCliente(
  db: D1Database,
  topes: TopesSaldoCliente,
  autorId: string,
) {
  const m = TOPES_SALDO_CLIENTE_MAXIMOS;
  for (const [k, v, maximo] of [
    ['porCarga', topes.porCarga, m.porCarga],
    ['porDiaEquipo', topes.porDiaEquipo, m.porDiaEquipo],
    ['porDiaCliente', topes.porDiaCliente, m.porDiaCliente],
  ] as const) {
    if (!Number.isSafeInteger(v) || v <= 0)
      throw new ErrorDatos('Escribe un tope mayor que cero.', k, 422);
    if (v > maximo) throw new ErrorDatos('Ese tope pasa el máximo de Divoox.', k, 422);
  }
  const antes = await leerTopesSaldoCliente(db);
  await db.batch([
    db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
      )
      .bind(CLAVE_TOPES, JSON.stringify(topes)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        autorId,
        'saldo_cliente_topes',
        'saldo_cliente',
        JSON.stringify(antes),
        JSON.stringify(topes),
      ),
  ]);
  return leerTopesSaldoCliente(db);
}

/**
 * El saldo disponible del cliente, en centavos de dólar: la suma de sus lotes vigentes (C-SALDO-LOTES).
 * Un regalo vencido ya no cuenta aunque el reloj todavía no haya dejado su movimiento.
 */
export async function saldoDeCliente(
  db: D1Database,
  clienteId: string,
  moneda: string = MONEDA_SALDO_DIVOOX,
): Promise<number> {
  return (await detalleSaldo(db, clienteId, moneda)).disponible;
}

/** La suma del libro del cliente (incluye un regalo vencido que el reloj todavía no barrió). */
export async function saldoLibroCliente(
  db: D1Database,
  clienteId: string,
  moneda: string = MONEDA_SALDO_DIVOOX,
): Promise<number> {
  const f = await db
    .prepare(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ? AND moneda = ?',
    )
    .bind(clienteId, moneda)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

/** La condición «al cliente le alcanza el saldo para ?monto» (la misma en las sentencias que restan). */
const ALCANZA = (cliente: string, monto: string) =>
  `(SELECT COALESCE(SUM(m.monto), 0) FROM saldo_cliente_movimientos m WHERE m.cliente_id = ${cliente} AND m.moneda = '${MONEDA_SALDO_DIVOOX}') >= ${monto}`;

export const NOMBRE_MOTIVO_CARGA: Record<MotivoCargaSaldo, string> = {
  carrera_regalo: 'Carrera de regalo',
  recarga_regalo: 'Recarga de regalo',
  prepago: 'Prepago del cliente',
};

/**
 * El equipo carga saldo a un cliente. Idempotente por `idempotencia` (el panel manda una por
 * formulario: un doble toque no carga dos veces). Los topes del día se comprueban en la MISMA
 * sentencia que escribe: dos cargas a la vez no pasan el tope juntas.
 */
export async function cargarSaldoCliente(
  env: Env | undefined,
  db: D1Database,
  p: {
    clienteId: string;
    monto: number;
    motivo: MotivoCargaSaldo;
    nota: string;
    comprobante: string;
    autorId: string;
    idempotencia: string;
    /** C-SALDO-LOTES: días hasta que vence este regalo (sin valor, no vence). El prepago nunca vence. */
    vigenciaDias?: number | null;
    /** C-PROMO-GERENTE: el saldo promocional manda su propio aviso («Recibiste X… Motivo: …»). */
    sinAviso?: boolean;
    /** C-PROMO-SIN-IPHONE: es dinero suyo que vuelve, no un regalo: suena también en el iPhone. */
    esDevolucion?: boolean;
  },
) {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('Escribe un monto mayor que cero.', 'monto', 422);
  if (p.motivo === 'prepago' && p.comprobante.trim().length < 3)
    throw new ErrorDatos(
      'Para un prepago del cliente escribe la referencia del pago.',
      'comprobante',
      422,
    );
  const cliente = await db
    .prepare("SELECT id, nombre FROM usuarios WHERE id = ? AND rol = 'cliente' AND activo = 1")
    .bind(p.clienteId)
    .first<{ id: string; nombre: string }>();
  if (!cliente) throw new ErrorDatos('No encontramos a ese cliente.', undefined, 404);
  const vigencia = p.motivo === 'prepago' ? 0 : Math.max(0, Math.floor(p.vigenciaDias ?? 0));
  if (vigencia > 365)
    throw new ErrorDatos('Un regalo vence en 365 días como mucho.', 'vigenciaDias', 422);
  // C-SALDO-LOTES: un saldo de antes pasa a lotes ANTES de que nazca uno nuevo.
  await asegurarLotes(db, p.clienteId);
  const topes = await leerTopesSaldoCliente(db);
  if (p.monto > topes.porCarga)
    throw new ErrorDatos('Esa carga pasa el tope por carga.', 'monto', 422);
  const referencia = `carga:${p.idempotencia}`;
  const ya = await db
    .prepare('SELECT id, cliente_id, monto FROM saldo_cliente_movimientos WHERE referencia = ?')
    .bind(referencia)
    .first<{ id: string; cliente_id: string; monto: number }>();
  if (ya) {
    if (ya.cliente_id !== p.clienteId || Number(ya.monto) !== p.monto)
      throw new ErrorDatos('Esa carga ya se registró con otros datos.', undefined, 409);
    return { id: ya.id, saldo: await saldoDeCliente(db, p.clienteId), repetida: true };
  }
  const id = nuevoId();
  const concepto = conceptoDeMotivo(p.motivo);
  const pais =
    (
      await db
        .prepare(
          'SELECT z.pais FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?',
        )
        .bind(p.clienteId)
        .first<{ pais: string | null }>()
    )?.pais ?? 'VE';
  const motivo = `${NOMBRE_MOTIVO_CARGA[p.motivo]}${p.nota.trim() ? ` · ${p.nota.trim()}` : ''}`;
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, autor_id, motivo, comprobante)
         SELECT ?1, ?2, ?3, '${MONEDA_SALDO_DIVOOX}', ?4, ?5, ?6, ?7, ?8
          WHERE (SELECT COALESCE(SUM(monto), 0) FROM saldo_cliente_movimientos
                  WHERE autor_id = ?6 AND monto > 0 AND creado_en > datetime('now', '-1 day') AND referencia LIKE 'carga:%') + ?3 <= ?9
            AND (SELECT COALESCE(SUM(monto), 0) FROM saldo_cliente_movimientos
                  WHERE cliente_id = ?2 AND autor_id IS NOT NULL AND monto > 0 AND creado_en > datetime('now', '-1 day') AND referencia LIKE 'carga:%') + ?3 <= ?10`,
      )
      .bind(
        id,
        p.clienteId,
        p.monto,
        concepto,
        referencia,
        p.autorId,
        motivo.slice(0, 160),
        p.comprobante.trim().slice(0, 80),
        topes.porDiaEquipo,
        topes.porDiaCliente,
      ),
    // C-SALDO-LOTES: su lote, con su origen y (si es regalo con vigencia) su vencimiento.
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, vence_en, movimiento_ref)
         SELECT ?1, ?2, '${MONEDA_SALDO_DIVOOX}', ?3, ?4, (SELECT zona_id FROM usuarios WHERE id = ?2), ?5, ?5,
                CASE WHEN ?6 > 0 THEN datetime('now', '+' || ?6 || ' days') END, ?7
          WHERE EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE id = ?8)`,
      )
      .bind(
        nuevoId(),
        p.clienteId,
        p.motivo === 'prepago' ? 'prepago' : 'regalo',
        p.motivo === 'prepago' ? 'prepago' : 'regalo_manual',
        p.monto,
        vigencia,
        referencia,
        id,
      ),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?, 'saldo_cliente_carga', ?, NULL, ? WHERE EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE id = ?)`,
      )
      .bind(
        p.autorId,
        `cliente:${p.clienteId}`,
        JSON.stringify({
          movimiento: id,
          monto: p.monto,
          moneda: MONEDA_SALDO_DIVOOX,
          motivo: p.motivo,
          nota: p.nota.trim().slice(0, 120),
          comprobante: p.comprobante.trim().slice(0, 80),
          vigenciaDias: vigencia || null,
        }),
        id,
      ),
    // M4: el prepago del cliente es dinero que Divoox YA recibió: su entrada queda en el libro de
    // Divoox (bolsillo «directo», concepto propio), aparte de los regalos, en el mismo lote.
    ...(p.motivo === 'prepago'
      ? [
          escribirEnLibro(
            db,
            `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
               SELECT ?, ?, 'directo', ?, '${MONEDA_SALDO_DIVOOX}', ?, 'saldo_cliente_prepago_recibido', ?, ?
                WHERE EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE id = ?)`,
          ).bind(
            crypto.randomUUID(),
            CUENTA_TUMBITE,
            pais,
            p.monto,
            `saldo-cliente-prepago:${id}`,
            p.autorId,
            id,
          ),
        ]
      : []),
  ]);
  if (!ins?.meta.changes)
    throw new ErrorDatos(
      'Esa carga pasa el tope del día (tuyo o de este cliente). Inténtalo mañana o pide que suban el tope.',
      'monto',
      422,
    );
  // C-CANCELACION-JUSTA: con saldo nuevo, primero se pagan sus cancelaciones pendientes (el conductor
  // las recibe en ese momento).
  await cobrarDeudasConSaldo(db, p.clienteId);
  const saldo = await saldoDeCliente(db, p.clienteId);
  if (p.sinAviso) return { id, saldo, repetida: false };
  await avisarSaldoCliente(env, db, p.clienteId, saldo, p.motivo !== 'prepago' && !p.esDevolucion);
  // 0.46 (30 nov 2026): el cliente también recibe «saldo cargado» por WhatsApp.
  const { whatsappSaldoCargado } = await import('./avisosWhatsappPasos');
  await whatsappSaldoCargado(env, db, {
    usuarioId: p.clienteId,
    monto: p.monto,
    moneda: MONEDA_SALDO_DIVOOX,
    por: p.motivo === 'prepago' ? 'recarga' : 'regalo',
    referencia: `saldo-cliente:${id}`,
    saldo,
  });
  return { id, saldo, repetida: false };
}

/** «Tienes X $ de Saldo Divoox»: el aviso al cliente cuando el equipo le carga saldo (nunca frena). */
async function avisarSaldoCliente(
  env: Env | undefined,
  db: D1Database,
  clienteId: string,
  saldo: number,
  // C-PROMO-SIN-IPHONE: una recarga pagada se avisa siempre; un regalo no suena en el iPhone.
  promocional: boolean,
) {
  if (!env || saldo <= 0) return;
  try {
    await notificar(env, db, { id: clienteId, app: 'cliente' }, (i) => ({
      titulo: i === 'en' ? 'You have Divoox Balance' : 'Tienes Saldo Divoox',
      cuerpo:
        i === 'en'
          ? `You have ${formatearMonto(saldo, 'USD', 'en')} of Divoox Balance. Use it to pay your next ride.`
          : `Tienes ${formatearMonto(saldo, 'USD', 'es')} de Saldo Divoox. Úsalo para pagar tu próximo viaje.`,
      datos: { tipo: 'saldo_divoox' },
      canal: 'dinero',
      promocional,
    }));
  } catch (e) {
    console.error('saldo cliente: no salió el aviso de la carga', String(e));
  }
}

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard). Las cancelaciones y «no se presentó» que el cliente debe a
 * Divoox se pagan solas con su Saldo Divoox (recargado o de regalo), una por una y en el orden en que
 * nacieron, mientras le alcance. El conductor ya las recibió al cancelar (en su saldo para trabajar):
 * lo que paga el cliente vuelve a Divoox. Sin saldo, la deuda sigue hasta que recargue: nunca se suma
 * al viaje de otro conductor (C-DEUDA-NUNCA-AL-CONDUCTOR).
 * Idempotente por deuda.
 */
export async function cobrarDeudasConSaldo(db: D1Database, clienteId: string): Promise<number> {
  const { results: deudas } = await db
    .prepare(
      `SELECT d.id, d.monto, d.conductor_id, d.operacion_id,
              (SELECT z.pais FROM operaciones o JOIN zonas z ON z.id = o.zona_id WHERE o.id = d.operacion_id) AS pais
         FROM deudas_pasajero d
        WHERE d.cliente_id = ? AND d.estado = 'pendiente' AND d.moneda = '${MONEDA_SALDO_DIVOOX}'
        ORDER BY d.creado_en LIMIT 20`,
    )
    .bind(clienteId)
    .all<{
      id: string;
      monto: number;
      conductor_id: string | null;
      operacion_id: string;
      pais: string | null;
    }>();
  if (!deudas.length) return 0;
  await asegurarLotes(db, clienteId);
  let cobradas = 0;
  for (const d of deudas) {
    const lotes = await lotesVigentes(db, clienteId);
    const plan = planDeConsumo(lotes, d.monto);
    if (!plan) break;
    const tipos = new Map(lotes.map((l) => [l.id, l.tipo]));
    const prepago = plan
      .filter((x) => tipos.get(x.loteId) === 'prepago')
      .reduce((t, x) => t + x.monto, 0);
    const ref = `deuda:${d.id}`;
    const movimientoId = nuevoId();
    const pais = d.pais ?? 'VE';
    const hay = `EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE id = '${movimientoId}')`;
    try {
      const [mov] = await db.batch([
        db
          .prepare(
            `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id, motivo)
             SELECT ?1, ?2, -?3, '${MONEDA_SALDO_DIVOOX}', 'uso_viaje', ?4, ?5, 'cargo_cancelacion' WHERE ${ALCANZA('?2', '?3')}`,
          )
          .bind(movimientoId, clienteId, d.monto, ref, d.operacion_id),
        ...sentenciasConsumir(db, {
          clienteId,
          referencia: ref,
          movimientoId,
          operacionId: d.operacion_id,
          plan,
        }),
        db
          .prepare(
            `UPDATE deudas_pasajero SET estado = 'cobrada', resuelta_en = datetime('now'), cobrada_en = 'saldo'
              WHERE id = ? AND estado = 'pendiente' AND ${hay}`,
          )
          .bind(d.id),
        // C-CANCELACION-JUSTA (ajuste de Richard): el conductor ya lo recibió al cancelar, en su saldo
        // para trabajar; lo que el cliente paga ahora vuelve a Divoox. Lo que salió de su PREPAGO es
        // dinero que Divoox ya recibió (entra a comisiones); lo que salió de un regalo de Divoox no mueve
        // caja (el regalo cubrió el crédito).
        escribirEnLibro(
          db,
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
             SELECT ?, ?, 'directo', ?, '${MONEDA_SALDO_DIVOOX}', ?, 'saldo_cliente_prepago_usado', ?, NULL
              WHERE ? > 0 AND ${hay}`,
        ).bind(crypto.randomUUID(), CUENTA_TUMBITE, pais, -prepago, `${ref}:prepago`, prepago),
        escribirEnLibro(
          db,
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
             SELECT ?, ?, 'comisiones', ?, '${MONEDA_SALDO_DIVOOX}', ?, 'cancelacion_recuperada', ?, NULL
              WHERE ? > 0 AND ${hay}`,
        ).bind(crypto.randomUUID(), CUENTA_TUMBITE, pais, prepago, `${ref}:recuperada`, prepago),
      ]);
      if (mov?.meta.changes) cobradas++;
      else break;
    } catch (e) {
      if (!/lote_insuficiente|lote_vencido|saldo_insuficiente/.test(String(e))) throw e;
      break;
    }
  }
  return cobradas;
}

/** Los últimos movimientos del saldo de un cliente (lo más nuevo primero). */
export async function movimientosSaldoCliente(db: D1Database, clienteId: string, limite = 50) {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.monto, m.moneda, m.concepto, m.referencia, m.operacion_id, m.motivo, m.comprobante, m.creado_en,
              a.nombre AS autor
         FROM saldo_cliente_movimientos m LEFT JOIN usuarios a ON a.id = m.autor_id
        WHERE m.cliente_id = ? ORDER BY m.creado_en DESC, m.rowid DESC LIMIT ?`,
    )
    .bind(clienteId, limite)
    .all<Record<string, unknown>>();
  return results.map((m) => ({
    id: String(m.id),
    monto: Number(m.monto),
    moneda: String(m.moneda),
    concepto: String(m.concepto),
    operacionId: m.operacion_id == null ? null : String(m.operacion_id),
    motivo: String(m.motivo ?? ''),
    comprobante: String(m.comprobante ?? ''),
    autor: m.autor == null ? null : String(m.autor),
    creadoEn: String(m.creado_en),
  }));
}

/**
 * C-SALDO-CLIENTE (I4): al borrar la cuenta, el saldo que quede se cierra a cero con un movimiento
 * `cierre_cuenta` (el libro sigue cuadrando y se ve quién y cuándo). Si parte de ese saldo era dinero
 * que el cliente prepagó (no un regalo), se abre un caso en la bandeja de dinero del equipo para
 * devolvérselo. Idempotente (referencia por cliente).
 */
export async function sentenciasCierreSaldo(db: D1Database, clienteId: string) {
  // C-SALDO-LOTES: primero vence lo que ya venció (queda su movimiento) y un saldo de antes pasa a
  // lotes; así el libro y los lotes dicen lo mismo al cerrar.
  await vencerLotes(db, { clienteId });
  await asegurarLotes(db, clienteId);
  const saldo = await saldoLibroCliente(db, clienteId);
  if (saldo <= 0) return { sentencias: [] as D1PreparedStatement[], cerrado: 0, porDevolver: 0 };
  // Se devuelve el prepago que queda en sus lotes (nunca vence; los regalos se gastan antes).
  const porDevolver = Math.max(0, Math.min(saldo, await prepagoRestante(db, clienteId)));
  // Lo que el equipo necesita para devolverlo: monto, referencia y fecha de cada prepago. El
  // contacto del cliente NO se guarda: la política de borrado lo elimina con la cuenta.
  const { results: prepagos } = await db
    .prepare(
      `SELECT monto, comprobante, creado_en FROM saldo_cliente_movimientos
        WHERE cliente_id = ? AND concepto = 'recarga' ORDER BY creado_en LIMIT 20`,
    )
    .bind(clienteId)
    .all<{ monto: number; comprobante: string; creado_en: string }>();
  const lista = (i: 'es' | 'en') =>
    prepagos
      .map(
        (x) =>
          `${formatearMonto(Number(x.monto), 'USD', i)} · ${x.comprobante || '—'} · ${x.creado_en}`,
      )
      .join('; ');
  const textos = JSON.stringify({
    es: `El cliente borró su cuenta con ${formatearMonto(saldo, 'USD', 'es')} de Saldo Divoox; ${formatearMonto(porDevolver, 'USD', 'es')} era prepago suyo y hay que devolvérselo. Prepagos (monto · referencia · fecha): ${lista('es')}. Su correo y su teléfono se borraron con la cuenta (política de borrado): búscalo por la referencia del pago original.`,
    en: `The customer deleted their account with ${formatearMonto(saldo, 'USD', 'en')} of Divoox Balance; ${formatearMonto(porDevolver, 'USD', 'en')} was their own prepayment and must be refunded. Prepayments (amount · reference · date): ${lista('en')}. Their email and phone were deleted with the account (deletion policy): find them through the original payment reference.`,
  });
  const ref = `cierre-cuenta:${clienteId}`;
  const [guardaLotes, consumosCierre] = sentenciasCierreLotes(db, clienteId, ref);
  const sentencias = [
    // Si los lotes no cuadran con el libro, el lote entero se frena (nunca se cierra a medias).
    ...(guardaLotes ? [guardaLotes] : []),
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, motivo)
         SELECT ?, ?, -?, '${MONEDA_SALDO_DIVOOX}', 'cierre_cuenta', ?, 'Cuenta borrada' WHERE ${ALCANZA('?2', '?3')}`,
      )
      .bind(nuevoId(), clienteId, saldo, ref),
    // Cada lote queda en cero (consumo «cierre»), atado al movimiento de arriba.
    ...(consumosCierre ? [consumosCierre] : []),
    ...(porDevolver > 0
      ? [
          db
            .prepare(
              `INSERT OR IGNORE INTO incidencias_dinero (id, tipo, referencia, cuenta_id, pais, moneda, monto_esperado, monto_recibido, detalle)
               SELECT ?, 'saldo_cliente_por_devolver', ?, ?, 'VE', '${MONEDA_SALDO_DIVOOX}', ?, 0, ?
                WHERE EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE referencia = ?)`,
            )
            .bind(
              crypto.randomUUID(),
              `saldo-cliente-devolver:${clienteId}`,
              clienteId,
              porDevolver,
              textos,
              ref,
            ),
        ]
      : []),
  ];
  return { sentencias, cerrado: saldo, porDevolver };
}

/** Cierra el saldo sola (sin borrar la cuenta). El borrado usa `sentenciasCierreSaldo` en su lote. */
export async function cerrarSaldoAlBorrar(db: D1Database, clienteId: string) {
  const c = await sentenciasCierreSaldo(db, clienteId);
  if (c.sentencias.length) await db.batch(c.sentencias);
  return { cerrado: c.cerrado, porDevolver: c.porDevolver };
}

// ───────────────────────── El saldo en un viaje ─────────────────────────

/**
 * Aparta `monto` del saldo para esta operación, en UN lote: el movimiento negativo solo entra si el
 * saldo alcanza (en la misma sentencia) y el uso solo nace si entró el movimiento. Devuelve si se
 * apartó. Repetirlo con la misma operación no aparta dos veces (referencia única).
 */
export async function apartarSaldoViaje(
  db: D1Database,
  p: {
    operacionId: string;
    clienteId: string;
    monto: number;
    pais: string;
    aparato?: string | null;
  },
): Promise<boolean> {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0) return false;
  const ref = `viaje:${p.operacionId}:uso`;
  await asegurarLotes(db, p.clienteId);
  // C-SALDO-LOTES: el plan (de qué lote sale cada centavo) se arma con lo leído; si otro pedido tomó
  // ese lote entretanto, el disparador frena el lote de sentencias entero y se vuelve a armar.
  for (let intento = 0; intento < 3; intento++) {
    const plan = planDeConsumo(await lotesVigentes(db, p.clienteId), p.monto);
    if (!plan) return false;
    try {
      const movimientoId = nuevoId();
      const [mov] = await db.batch([
        db
          .prepare(
            `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id)
             SELECT ?1, ?2, -?3, '${MONEDA_SALDO_DIVOOX}', 'uso_viaje', ?4, ?5 WHERE ${ALCANZA('?2', '?3')}`,
          )
          .bind(movimientoId, p.clienteId, p.monto, ref, p.operacionId),
        ...sentenciasConsumir(db, {
          clienteId: p.clienteId,
          referencia: ref,
          movimientoId,
          operacionId: p.operacionId,
          plan,
        }),
        db
          .prepare(
            `INSERT OR IGNORE INTO usos_saldo_divoox (operacion_id, cliente_id, monto, apartado, moneda, pais, aparato)
             SELECT ?1, ?2, ?3, ?3, '${MONEDA_SALDO_DIVOOX}', ?4, ?6
              WHERE EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE referencia = ?5)`,
          )
          .bind(p.operacionId, p.clienteId, p.monto, p.pais, ref, p.aparato ?? null),
      ]);
      return Boolean(mov?.meta.changes);
    } catch (e) {
      const m = String(e);
      // Otro pedido ganó el mismo lote (o el saldo): se vuelve a leer. Cualquier otro error sube.
      if (!/lote_insuficiente|lote_vencido|saldo_insuficiente/.test(m)) throw e;
    }
  }
  return false;
}

/** Viajes pagados con Saldo Divoox que un conductor puede tomar en 24 horas (como el tope del regalo). */
export const TOPE_DIARIO_SALDO_CONDUCTOR = 10;

/**
 * Antes de que un conductor acepte un viaje pagado (en parte) con Saldo Divoox, las mismas llaves del
 * regalo por código (`tomarRegaloConductor`): no puede ser quien lo pidió (su cuenta, su celular o su
 * aparato) ni pasar el tope diario de viajes con saldo; cada intento frenado deja su alerta para el
 * reporte del equipo. Si pasa, el uso queda a su nombre. Lanza 409 con el motivo.
 */
export async function tomarSaldoConductor(
  db: D1Database,
  operacionId: string,
  conductorId: string,
  aparatoConductor: string | null = null,
) {
  const f = await db
    .prepare(
      `SELECT u.cliente_id, u.aparato, u.conductor_id, cli.telefono_canonico AS tel_cliente,
              yo.telefono_canonico AS tel_conductor
         FROM usos_saldo_divoox u LEFT JOIN usuarios cli ON cli.id = u.cliente_id
         LEFT JOIN usuarios yo ON yo.id = ?2
        WHERE u.operacion_id = ?1 AND u.estado = 'apartado'`,
    )
    .bind(operacionId, conductorId)
    .first<{
      cliente_id: string;
      aparato: string | null;
      conductor_id: string | null;
      tel_cliente: string | null;
      tel_conductor: string | null;
    }>();
  if (!f || f.conductor_id === conductorId) return;
  const { alerta } = await import('./regalosDivoox');
  const propio =
    f.cliente_id === conductorId ||
    (f.tel_cliente != null && f.tel_cliente === f.tel_conductor) ||
    (aparatoConductor != null && f.aparato != null && aparatoConductor === f.aparato);
  if (propio) {
    await alerta(db, {
      tipo: 'saldo_propio',
      operacionId,
      clienteId: f.cliente_id,
      conductorId,
      detalle:
        'El conductor intentó tomar un viaje pagado con el Saldo Divoox de su propia cuenta, teléfono o aparato.',
    });
    throw new ErrorDatos(
      'No puedes tomar un viaje pagado con el Saldo Divoox de tu propia cuenta o tu propio teléfono.',
      undefined,
      409,
    );
  }
  const hoy = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM usos_saldo_divoox WHERE conductor_id = ? AND estado <> 'liberado' AND tomado_en > datetime('now', '-1 day')",
    )
    .bind(conductorId)
    .first<{ n: number }>();
  if (Number(hoy?.n ?? 0) >= TOPE_DIARIO_SALDO_CONDUCTOR) {
    await alerta(db, {
      tipo: 'saldo_tope_diario',
      operacionId,
      clienteId: f.cliente_id,
      conductorId,
      detalle: `El conductor llegó al tope de ${TOPE_DIARIO_SALDO_CONDUCTOR} viajes pagados con Saldo Divoox en 24 horas.`,
    });
    throw new ErrorDatos(
      'Ya tomaste todos los viajes pagados con Saldo Divoox permitidos por hoy. Este viaje pasará a otro conductor.',
      undefined,
      409,
    );
  }
  await db
    .prepare(
      "UPDATE usos_saldo_divoox SET conductor_id = ?, tomado_en = datetime('now') WHERE operacion_id = ? AND estado = 'apartado'",
    )
    .bind(conductorId, operacionId)
    .run();
}

/** El conductor no se quedó con el viaje (lo soltó u otro lo tomó): el uso deja de estar a su nombre. */
export async function soltarSaldoConductor(
  db: D1Database,
  operacionId: string,
  conductorId: string,
) {
  await db
    .prepare(
      "UPDATE usos_saldo_divoox SET conductor_id = NULL, tomado_en = NULL WHERE operacion_id = ? AND conductor_id = ? AND estado = 'apartado'",
    )
    .bind(operacionId, conductorId)
    .run();
}

/** Lo que el Saldo Divoox cubre (apartado o cobrado) en una operación, o 0. */
export async function saldoDeOperacion(db: D1Database, operacionId: string): Promise<number> {
  const f = await db
    .prepare(
      "SELECT monto FROM usos_saldo_divoox WHERE operacion_id = ? AND estado IN ('apartado', 'cobrado', 'en_revision')",
    )
    .bind(operacionId)
    .first<{ monto: number }>();
  return Number(f?.monto ?? 0);
}

/**
 * El viaje no se hizo (cancelado, sin conductor, no se presentó sin cargo, no se pudo crear): lo
 * apartado vuelve ENTERO al saldo. Una sola vez.
 */
/** C-SALDO-LOTES: antes de devolver a los lotes de una operación, el saldo de antes de su cliente pasa a lotes. */
async function asegurarLotesDeOperacion(db: D1Database, operacionId: string) {
  const u = await db
    .prepare('SELECT cliente_id FROM usos_saldo_divoox WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ cliente_id: string }>();
  if (u) await asegurarLotes(db, u.cliente_id);
}

export async function liberarSaldoViaje(db: D1Database, operacionId: string, motivo: string) {
  await asegurarLotesDeOperacion(db, operacionId);
  const ref = `viaje:${operacionId}:devolucion`;
  const movimientoId = nuevoId();
  const r = await db.batch([
    // Vuelve lo apartado menos lo que ya volvió como sobrante (si el cierre se cortó a mitad).
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id, motivo)
         SELECT ?1, cliente_id, apartado - COALESCE((SELECT SUM(x.monto) FROM saldo_cliente_movimientos x
                                                     WHERE x.referencia = 'viaje:' || ?4 || ':sobrante'), 0),
                moneda, 'devolucion', ?2, operacion_id, ?3
           FROM usos_saldo_divoox WHERE operacion_id = ?4 AND estado = 'apartado'
            AND apartado - COALESCE((SELECT SUM(x.monto) FROM saldo_cliente_movimientos x
                                     WHERE x.referencia = 'viaje:' || ?4 || ':sobrante'), 0) > 0`,
      )
      .bind(movimientoId, ref, motivo.slice(0, 80), operacionId),
    // C-SALDO-LOTES: a los mismos lotes de los que salió (solo si el movimiento nace en ESTE intento).
    ...sentenciasDevolver(db, { operacionId, referencia: ref, monto: DEVOLVER_TODO, movimientoId }),
    db
      .prepare(
        `UPDATE usos_saldo_divoox SET estado = 'liberado', monto = 0, cerrado_en = datetime('now'), motivo = ?
          WHERE operacion_id = ? AND estado = 'apartado'
            AND EXISTS (SELECT 1 FROM saldo_cliente_movimientos WHERE referencia = ?)`,
      )
      .bind(motivo.slice(0, 80), operacionId, `viaje:${operacionId}:devolucion`),
    db
      .prepare(
        'UPDATE viajes SET saldo_divoox = 0 WHERE operacion_id = ? AND saldo_divoox <> 0 AND EXISTS (SELECT 1 FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = ?)',
      )
      .bind(operacionId, operacionId, 'liberado'),
  ]);
  // La que cambia el uso a «liberado» es la penúltima (la última pone el viaje en 0).
  return Number(r[r.length - 2]?.meta.changes ?? 0) > 0;
}

/** Acredita al conductor lo cubierto por el saldo (estado de origen `desde`), en un lote. */
async function pagarSaldoAlConductor(
  db: D1Database,
  p: { operacionId: string; conductorId: string; monto: number; desde: 'apartado' | 'en_revision' },
) {
  const ref = `saldo-divoox:${p.operacionId}`;
  const [cierre] = await db.batch([
    db
      .prepare(
        `UPDATE usos_saldo_divoox SET estado = 'cobrado', monto = ?, conductor_id = ?, cerrado_en = datetime('now')
          WHERE operacion_id = ? AND estado = ?`,
      )
      .bind(p.monto, p.conductorId, p.operacionId, p.desde),
    // Va a sus GANANCIAS por el mismo camino del regalo de Divoox (se le paga por pago móvil o lo
    // pasa a su saldo con un toque).
    db
      .prepare(
        `INSERT OR IGNORE INTO movimientos (id, usuario_id, monto, concepto, referencia)
         SELECT ?, ?, ?, 'regalo', ? WHERE ? > 0
           AND EXISTS (SELECT 1 FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'cobrado' AND conductor_id = ?)
           AND NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?)`,
      )
      .bind(nuevoId(), p.conductorId, p.monto, ref, p.monto, p.operacionId, p.conductorId, ref),
    // La contrapartida en el libro de Divoox, en DOS partes que nunca se mezclan (C-SALDO-LOTES):
    // - lo que salió de REGALOS lo paga la cuenta de Divoox (gasto de regalos, bolsillo de comisiones);
    // - lo que salió del PREPAGO del cliente sale del dinero que ya se le recibió (bolsillo «directo»).
    // De qué lotes salió lo dicen sus consumos; un uso de antes de los lotes se toma todo como regalo.
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?1, ?2, 'comisiones', u.pais, u.moneda, -(u.monto - MIN(u.monto, ${SQL_PARTE_DE_USO('prepago')})),
                'saldo_divoox_pagado', ?3, NULL
           FROM usos_saldo_divoox u WHERE u.operacion_id = ?4 AND u.estado = 'cobrado' AND u.conductor_id = ?5
            AND u.monto - MIN(u.monto, ${SQL_PARTE_DE_USO('prepago')}) > 0`,
    ).bind(crypto.randomUUID(), CUENTA_TUMBITE, `${ref}:divoox`, p.operacionId, p.conductorId),
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?1, ?2, 'directo', u.pais, u.moneda, -MIN(u.monto, ${SQL_PARTE_DE_USO('prepago')}),
                'saldo_cliente_prepago_usado', ?3, NULL
           FROM usos_saldo_divoox u WHERE u.operacion_id = ?4 AND u.estado = 'cobrado' AND u.conductor_id = ?5
            AND MIN(u.monto, ${SQL_PARTE_DE_USO('prepago')}) > 0`,
    ).bind(crypto.randomUUID(), CUENTA_TUMBITE, `${ref}:prepago`, p.operacionId, p.conductorId),
    db
      .prepare('UPDATE viajes SET saldo_divoox = ? WHERE operacion_id = ?')
      .bind(p.monto, p.operacionId),
  ]);
  return Boolean(cierre?.meta.changes);
}

export type CierreSaldoViaje = { monto: number; enRevision: boolean };

/**
 * El cierre del saldo de un viaje terminado. `maximo` = lo que queda del total final después del
 * regalo: el saldo cubre hasta eso y nunca más de lo apartado; la diferencia que sobre vuelve al
 * saldo del cliente. Si el viaje no parece real, queda en revisión (el pasajero ya pagó su parte con
 * saldo; el conductor no la recibe hasta que el equipo apruebe). Idempotente.
 */
export async function cerrarSaldoDeViaje(
  db: D1Database,
  p: { operacionId: string; conductorId: string; maximo: number; alTerminar: boolean },
): Promise<CierreSaldoViaje> {
  const u = await db
    .prepare(
      "SELECT apartado, monto, estado FROM usos_saldo_divoox WHERE operacion_id = ? AND estado IN ('apartado', 'en_revision', 'cobrado')",
    )
    .bind(p.operacionId)
    .first<{ apartado: number; monto: number; estado: string }>();
  if (!u) return { monto: 0, enRevision: false };
  if (u.estado === 'cobrado') return { monto: Number(u.monto), enRevision: false };
  if (u.estado === 'en_revision') return { monto: Number(u.monto), enRevision: true };
  const apartado = Number(u.apartado);
  const monto = Math.max(0, Math.min(apartado, Math.floor(p.maximo)));
  if (monto === 0) {
    await liberarSaldoViaje(db, p.operacionId, 'sin_monto');
    return { monto: 0, enRevision: false };
  }
  // El total final bajó: lo que sobra de lo apartado vuelve al saldo del cliente (una vez), a los
  // mismos lotes (primero el prepago, al final el regalo que vence antes: C-SALDO-LOTES).
  if (monto < apartado) {
    await asegurarLotesDeOperacion(db, p.operacionId);
    const ref = `viaje:${p.operacionId}:sobrante`;
    const movimientoId = nuevoId();
    await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id, motivo)
           SELECT ?, cliente_id, ?, moneda, 'devolucion', ?, operacion_id, 'total_final_menor'
             FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'apartado'`,
        )
        .bind(movimientoId, apartado - monto, ref, p.operacionId),
      ...sentenciasDevolver(db, {
        operacionId: p.operacionId,
        referencia: ref,
        monto: apartado - monto,
        movimientoId,
      }),
    ]);
  }
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: UNA decisión por viaje. Si el equipo ya resolvió su cobro, el saldo la
  // sigue; si está pendiente, espera con él aunque sus propias medidas den bien.
  const cobro = await revisionDelCobro(db, p.operacionId);
  if (cobro?.estado === 'rechazado') {
    await liberarSaldoViaje(db, p.operacionId, 'revision_rechazada');
    return { monto: 0, enRevision: false };
  }
  const medida = cobro?.estado === 'aprobado' ? null : await medirViajeReal(db, p);
  if (cobro?.estado !== 'pendiente' && (!medida || medida.motivos.length === 0)) {
    await pagarSaldoAlConductor(db, { ...p, monto, desde: 'apartado' });
    return { monto, enRevision: false };
  }
  const propios = medida?.motivos.length ? medida : null;
  const motivos = propios?.motivos ?? cobro?.motivos ?? [];
  const detalle = propios
    ? detalleRevision(propios.motivos, propios.medidas)
    : (cobro?.detalle ?? '');
  await db.batch([
    db
      .prepare(
        `UPDATE usos_saldo_divoox SET estado = 'en_revision', monto = ?, conductor_id = ?, motivos = ?, detalle = ?
          WHERE operacion_id = ? AND estado = 'apartado'`,
      )
      .bind(monto, p.conductorId, JSON.stringify(motivos), detalle, p.operacionId),
    db
      .prepare('UPDATE viajes SET saldo_divoox = ? WHERE operacion_id = ?')
      .bind(monto, p.operacionId),
  ]);
  return { monto, enRevision: true };
}

/**
 * De dónde salió el saldo de un viaje en revisión (C-TARJETA-POR-CASO, 17 dic 2026, Richard): un regalo
 * o una promoción (con su nombre), una recarga o un bono de bienvenida. Sale de los lotes que pagaron el
 * viaje (consumos «uso» de esa operación). Si el viaje es anterior a los lotes, no se inventa: lista vacía.
 */
export type OrigenSaldoRevision = {
  tipo: 'recarga' | 'bienvenida' | 'promocion' | 'regalo' | 'otro';
  /** El nombre de la promoción (el motivo de la carga masiva); sin nombre, null. */
  nombre: string | null;
  monto: number;
};
const TIPO_ORIGEN_LOTE: Record<string, OrigenSaldoRevision['tipo']> = {
  prepago: 'recarga',
  bienvenida: 'bienvenida',
  masiva: 'promocion',
  fidelidad: 'promocion',
  regalo_manual: 'regalo',
};

/** Lo que el saldo de clientes tiene en revisión (lo pendiente primero). */
export async function revisionesSaldo(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT u.operacion_id, u.monto, u.moneda, u.motivos, u.detalle, u.estado, u.creado_en, u.cerrado_en,
              cli.nombre AS cliente, con.nombre AS conductor,
              COALESCE(o.zona_id, r.zona_base_id, r.zona_id) AS zona_id,
              COALESCE(zo.nombre, zr.nombre, zb.nombre) AS ciudad
         FROM usos_saldo_divoox u
         LEFT JOIN usuarios cli ON cli.id = u.cliente_id LEFT JOIN usuarios con ON con.id = u.conductor_id
         LEFT JOIN operaciones o ON o.id = u.operacion_id
         LEFT JOIN zonas zo ON zo.id = o.zona_id
         LEFT JOIN repartidores r ON r.usuario_id = u.conductor_id
         LEFT JOIN zonas zr ON zr.id = r.zona_id
         LEFT JOIN zonas zb ON zb.id = r.zona_base_id
        WHERE u.estado = 'en_revision'
          -- Los que se deciden en «Cobros de viajes en revisión» no salen aquí también.
          AND ${SIN_COBRO_PENDIENTE('u.operacion_id')}
        ORDER BY u.creado_en DESC LIMIT 100`,
    )
    .all<Record<string, unknown>>();
  const { results: lotes } = await db
    .prepare(
      `SELECT c.operacion_id AS op, l.origen, m.motivo AS carga, SUM(c.monto) AS monto
         FROM usos_saldo_divoox u
         JOIN saldo_cliente_consumos c ON c.operacion_id = u.operacion_id AND c.tipo = 'uso'
         JOIN saldo_cliente_lotes l ON l.id = c.lote_id
         LEFT JOIN saldo_cargas_masivas m ON m.id = l.regla_id AND l.origen = 'masiva'
        WHERE u.estado = 'en_revision'
        GROUP BY c.operacion_id, l.origen, l.regla_id`,
    )
    .all<{ op: string; origen: string; carga: string | null; monto: number }>();
  const origenes = new Map<string, OrigenSaldoRevision[]>();
  for (const l of lotes) {
    const lista = origenes.get(l.op) ?? [];
    lista.push({
      tipo: TIPO_ORIGEN_LOTE[l.origen] ?? 'otro',
      nombre: l.carga ? String(l.carga) : null,
      monto: Number(l.monto),
    });
    origenes.set(l.op, lista);
  }
  return results.map((r) => ({
    operacionId: String(r.operacion_id),
    monto: Number(r.monto),
    moneda: String(r.moneda),
    motivos: JSON.parse(String(r.motivos ?? '[]')) as MotivoRevision[],
    detalle: String(r.detalle ?? ''),
    cliente: String(r.cliente ?? '').split(' ')[0] ?? '',
    conductor: String(r.conductor ?? ''),
    creadoEn: String(r.creado_en),
    /** La ciudad del viaje; si no la hay, la del conductor. */
    zonaId: r.zona_id ? String(r.zona_id) : null,
    ciudad: r.ciudad ? String(r.ciudad) : null,
    origenes: origenes.get(String(r.operacion_id)) ?? [],
  }));
}

/**
 * C-REGALO-EN-REVISION-VISIBLE (9 dic 2026, Richard) — todos los países con Saldo Divoox. Lo que el
 * CONDUCTOR tiene en revisión del Saldo Divoox de sus pasajeros, carrera por carrera, con el motivo
 * en sus palabras y en los dos idiomas. Antes no lo veía en ningún lado y creía que la carrera «no
 * aparecía». Solo lee (índice del conductor y estado): mirar no escribe. Con `operacionId`, solo esa
 * carrera (el detalle del viaje).
 */
export type SaldoEnRevisionConductor = {
  operacionId: string;
  monto: number;
  moneda: string;
  detalle: { es: string; en: string };
  creadoEn: string;
};
export async function saldoEnRevisionDeConductor(
  db: D1Database,
  conductorId: string,
  operacionId?: string,
): Promise<SaldoEnRevisionConductor[]> {
  const { results } = await db
    .prepare(
      `SELECT operacion_id, monto, moneda, detalle, creado_en FROM usos_saldo_divoox
        WHERE conductor_id = ?1 AND estado = 'en_revision' AND monto > 0 AND (?2 IS NULL OR operacion_id = ?2)
        ORDER BY creado_en DESC LIMIT 20`,
    )
    .bind(conductorId, operacionId ?? null)
    .all<{
      operacion_id: string;
      monto: number;
      moneda: string;
      detalle: string | null;
      creado_en: string;
    }>();
  return results.map((r) => ({
    operacionId: r.operacion_id,
    monto: Number(r.monto),
    moneda: r.moneda || MONEDA_SALDO_DIVOOX,
    detalle: {
      es: detalleParaConductor(r.detalle ?? '', 'es'),
      en: detalleParaConductor(r.detalle ?? '', 'en'),
    },
    creadoEn: r.creado_en,
  }));
}

/**
 * C-REGALO-EN-REVISION-VISIBLE: el aviso al conductor cuando el equipo resuelve el saldo en revisión
 * de su carrera (aprobado: ya está en sus ganancias; rechazado: con el motivo, sin culparlo). Nunca
 * frena la resolución: si el aviso no sale, queda en el registro.
 */
async function avisarRevisionResuelta(
  env: Env | undefined,
  db: D1Database,
  p: { conductorId: string; monto: number; moneda: string; detalle: string; aprobado: boolean },
) {
  if (!env) return;
  try {
    await notificar(env, db, { id: p.conductorId, app: 'repartidor' }, (i) => {
      const monto = formatearMonto(p.monto, p.moneda || MONEDA_SALDO_DIVOOX, i);
      const motivo = detalleParaConductor(p.detalle, i);
      if (p.aprobado)
        return i === 'en'
          ? {
              titulo: 'Divoox Balance approved',
              cuerpo: `We approved ${monto} of Divoox Balance from your trip. It’s now in your earnings.`,
              canal: 'dinero',
              datos: { tipo: 'saldo_divoox_revision' },
            }
          : {
              titulo: 'Saldo Divoox aprobado',
              cuerpo: `Aprobamos ${monto} del Saldo Divoox de tu carrera: ya está en tus ganancias.`,
              canal: 'dinero',
              datos: { tipo: 'saldo_divoox_revision' },
            };
      return i === 'en'
        ? {
            titulo: 'We couldn’t approve your Divoox Balance',
            cuerpo: `We couldn’t approve ${monto} of Divoox Balance from your trip: ${motivo}. If you think this is a mistake, write to us from Help in the app and we’ll review it with you.`,
            canal: 'dinero',
            datos: { tipo: 'saldo_divoox_revision' },
          }
        : {
            titulo: 'No pudimos aprobar tu Saldo Divoox',
            cuerpo: `No pudimos aprobar ${monto} del Saldo Divoox de tu carrera: ${motivo}. Si crees que es un error, escríbenos desde Ayuda en la app y lo revisamos contigo.`,
            canal: 'dinero',
            datos: { tipo: 'saldo_divoox_revision' },
          };
    });
  } catch (e) {
    console.error('saldo cliente: no salió el aviso de la revisión al conductor', String(e));
  }
}

/**
 * El equipo resuelve un saldo en revisión. Aprobado: se le acredita al conductor. Rechazado: el
 * saldo vuelve al cliente (Divoox no paga un viaje que no fue). Una sola vez; queda en la auditoría.
 * C-REGALO-EN-REVISION-VISIBLE: con `env`, el conductor recibe el aviso en los dos casos.
 */
export async function resolverRevisionSaldo(
  db: D1Database,
  p: { operacionId: string; aprobar: boolean; autorId: string; nota: string; env?: Env },
) {
  const u = await db
    .prepare(
      "SELECT conductor_id, monto, moneda, detalle FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'en_revision'",
    )
    .bind(p.operacionId)
    .first<{
      conductor_id: string | null;
      monto: number;
      moneda: string | null;
      detalle: string | null;
    }>();
  if (!u || !u.conductor_id)
    throw new ErrorDatos('Este saldo ya fue revisado. Actualiza la pantalla.', undefined, 409);
  const auditoria = db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      p.autorId,
      p.aprobar ? 'saldo_cliente_revision_aprobada' : 'saldo_cliente_revision_rechazada',
      `viaje:${p.operacionId}`,
      JSON.stringify({ estado: 'en_revision', monto: Number(u.monto) }),
      JSON.stringify({ nota: p.nota.slice(0, 200) }),
    );
  const aviso = {
    conductorId: u.conductor_id,
    monto: Number(u.monto),
    moneda: u.moneda ?? MONEDA_SALDO_DIVOOX,
    detalle: u.detalle ?? '',
  };
  if (p.aprobar) {
    const ok = await pagarSaldoAlConductor(db, {
      operacionId: p.operacionId,
      conductorId: u.conductor_id,
      monto: Number(u.monto),
      desde: 'en_revision',
    });
    if (!ok)
      throw new ErrorDatos('Este saldo ya fue revisado. Actualiza la pantalla.', undefined, 409);
    await auditoria.run();
    await avisarRevisionResuelta(p.env, db, { ...aviso, aprobado: true });
    return { pagado: Number(u.monto) };
  }
  await asegurarLotesDeOperacion(db, p.operacionId);
  const ref = `viaje:${p.operacionId}:rechazo`;
  const movimientoId = nuevoId();
  const lote = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id, motivo)
         SELECT ?, cliente_id, monto, moneda, 'devolucion', ?, operacion_id, 'revision_rechazada'
           FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'en_revision' AND monto > 0`,
      )
      .bind(movimientoId, ref, p.operacionId),
    // C-SALDO-LOTES: a los mismos lotes de los que salió (solo si el movimiento nace en ESTE intento).
    ...sentenciasDevolver(db, {
      operacionId: p.operacionId,
      referencia: ref,
      monto: DEVOLVER_TODO,
      movimientoId,
    }),
    db
      .prepare(
        `UPDATE usos_saldo_divoox SET estado = 'liberado', monto = 0, cerrado_en = datetime('now'), motivo = 'revision_rechazada', resuelto_por = ?
          WHERE operacion_id = ? AND estado = 'en_revision'`,
      )
      .bind(p.autorId, p.operacionId),
    db.prepare('UPDATE viajes SET saldo_divoox = 0 WHERE operacion_id = ?').bind(p.operacionId),
    auditoria,
  ]);
  // La que cambia el uso a «liberado» va antes de las dos últimas (el viaje en 0 y la auditoría).
  const cambio = lote[lote.length - 3];
  if (!cambio?.meta.changes)
    throw new ErrorDatos('Este saldo ya fue revisado. Actualiza la pantalla.', undefined, 409);
  await avisarRevisionResuelta(p.env, db, { ...aviso, aprobado: false });
  return { pagado: 0 };
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo resuelve el cobro del viaje y el Saldo Divoox va con esa
 * decisión. Aprobado: lo retenido se le acredita al conductor. Rechazado: vuelve al pasajero y, si el
 * conductor ya lo había recibido (el aviso llegó después de terminar), sale de sus ganancias. Idempotente:
 * con el saldo ya cerrado así, no hace nada. Lo que sigue apartado lo cierra `cerrarSaldoDeViaje`.
 */
export async function resolverSaldoDelViaje(
  db: D1Database,
  p: { operacionId: string; aprobar: boolean; autorId: string; nota: string },
) {
  const u = await db
    .prepare('SELECT estado, motivo FROM usos_saldo_divoox WHERE operacion_id = ?')
    .bind(p.operacionId)
    .first<{ estado: string; motivo: string | null }>();
  if (!u) return;
  if (u.estado === 'en_revision') await resolverRevisionSaldo(db, p);
  else if (u.estado === 'apartado' && !p.aprobar)
    await liberarSaldoViaje(db, p.operacionId, 'revision_rechazada');
  else if (u.estado === 'cobrado' && !p.aprobar) await revertirSaldoCobrado(db, p);
  else if (u.estado === 'liberado' && p.aprobar && u.motivo === 'revision_rechazada')
    throw new ErrorDatos(
      'El Saldo Divoox de este viaje ya volvió al pasajero, así que no se puede aprobar. Recházalo para cerrarlo.',
      undefined,
      409,
    );
}

/** El saldo que el conductor ya recibió vuelve al pasajero, a los mismos lotes, con sus asientos contrarios. */
async function revertirSaldoCobrado(
  db: D1Database,
  p: { operacionId: string; autorId: string; nota: string },
) {
  await asegurarLotesDeOperacion(db, p.operacionId);
  const refCliente = `viaje:${p.operacionId}:rechazo`;
  const ref = `cobro-rechazado:${p.operacionId}:saldo`;
  const movimientoId = nuevoId();
  const contrario = (parte: 'divoox' | 'prepago') =>
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?1, cuenta_id, bolsillo, pais, moneda, -monto, concepto, ?2, ?3 FROM libro WHERE referencia = ?4`,
    ).bind(
      crypto.randomUUID(),
      `${ref}:${parte}`,
      p.autorId,
      `saldo-divoox:${p.operacionId}:${parte}`,
    );
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, operacion_id, motivo)
         SELECT ?, cliente_id, monto, moneda, 'devolucion', ?, operacion_id, 'revision_rechazada'
           FROM usos_saldo_divoox WHERE operacion_id = ? AND estado = 'cobrado' AND monto > 0`,
      )
      .bind(movimientoId, refCliente, p.operacionId),
    ...sentenciasDevolver(db, {
      operacionId: p.operacionId,
      referencia: refCliente,
      monto: DEVOLVER_TODO,
      movimientoId,
    }),
    db
      .prepare(
        `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
         SELECT ?1, conductor_id, -monto, 'ajuste', ?2 FROM usos_saldo_divoox
          WHERE operacion_id = ?3 AND estado = 'cobrado' AND monto > 0
            AND NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?2)`,
      )
      .bind(nuevoId(), ref, p.operacionId),
    contrario('divoox'),
    contrario('prepago'),
    db.prepare('UPDATE viajes SET saldo_divoox = 0 WHERE operacion_id = ?').bind(p.operacionId),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, 'saldo_cliente_cobro_revertido', 'viaje:' || operacion_id,
                json_object('estado', estado, 'monto', monto), json_object('nota', ?2)
           FROM usos_saldo_divoox WHERE operacion_id = ?3 AND estado = 'cobrado'`,
      )
      .bind(p.autorId, p.nota.slice(0, 200), p.operacionId),
    db
      .prepare(
        `UPDATE usos_saldo_divoox SET estado = 'liberado', monto = 0, cerrado_en = datetime('now'), motivo = 'revision_rechazada', resuelto_por = ?
          WHERE operacion_id = ? AND estado = 'cobrado'`,
      )
      .bind(p.autorId, p.operacionId),
  ]);
}

/** Minutos que el reloj espera antes de cerrar el saldo de un viaje recién terminado. */
const MINUTOS_RELOJ_ESPERA = 10;

/**
 * El reloj: libera lo apartado de viajes que no se hicieron y cierra lo de viajes terminados cuyo
 * cierre se cortó. Lee solo los usos abiertos (índice parcial); sin ninguno, no escribe.
 */
export async function barrerSaldos(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT u.operacion_id, u.creado_en < datetime('now', '-30 minutes') AS viejo,
              o.estado_general, o.conductor_id, v.total_final_centavos,
              v.terminado_en > datetime('now', '-${MINUTOS_RELOJ_ESPERA} minutes') AS reciente,
              -- C-PROMO-CONDUCTOR-FUNDADOR: más la carrera invitada (el saldo nunca cubre lo ya cubierto).
              COALESCE((SELECT rg.monto FROM usos_cupon_divoox rg WHERE rg.operacion_id = u.operacion_id AND rg.estado <> 'liberado'), 0)
                + COALESCE((SELECT fv.cubre FROM fundador_viajes fv WHERE fv.operacion_id = u.operacion_id AND fv.estado <> 'liberado'), 0) AS regalo
         FROM usos_saldo_divoox u
         LEFT JOIN operaciones o ON o.id = u.operacion_id
         LEFT JOIN viajes v ON v.operacion_id = u.operacion_id
        WHERE u.estado = 'apartado' AND u.operacion_id NOT LIKE 'pedido:%'
          -- Solo lo que se puede cerrar o devolver ya: un viaje en curso no ocupa el lugar de otro.
          AND (o.estado_general IN ('cancelada', 'sin_conductor')
               OR (o.estado_general = 'terminada' AND v.total_final_centavos IS NOT NULL
                   AND v.terminado_en <= datetime('now', '-${MINUTOS_RELOJ_ESPERA} minutes'))
               OR (o.id IS NULL AND u.creado_en < datetime('now', '-30 minutes')))
        ORDER BY u.creado_en LIMIT 100`,
    )
    .all<{
      operacion_id: string;
      viejo: number;
      estado_general: string | null;
      conductor_id: string | null;
      total_final_centavos: number | null;
      reciente: number | null;
      regalo: number | null;
    }>();
  let n = 0;
  for (const r of results) {
    if (r.estado_general === 'terminada' && r.conductor_id) {
      if (r.total_final_centavos == null || Number(r.reciente) === 1) continue;
      const c = await cerrarSaldoDeViaje(db, {
        operacionId: r.operacion_id,
        conductorId: r.conductor_id,
        maximo: Math.max(0, Number(r.total_final_centavos) - Number(r.regalo ?? 0)),
        alTerminar: false,
      });
      if (c.monto) n++;
    } else if (r.estado_general === 'cancelada' || r.estado_general === 'sin_conductor') {
      if (await liberarSaldoViaje(db, r.operacion_id, r.estado_general)) n++;
    } else if (r.viejo && !r.estado_general) {
      // Una operación que nunca llegó a nacer.
      if (await liberarSaldoViaje(db, r.operacion_id, 'sin_operacion')) n++;
    }
  }
  return n + (await barrerSaldosDePedidos(db));
}

/**
 * C-PAGO-DIVIDIDO: el saldo apartado de un pedido de comida (clave `pedido:<id>`). Vuelve si el pedido
 * se canceló (o nunca nació); se paga al repartidor si el pedido ya se concilió y el cierre se cortó.
 */
async function barrerSaldosDePedidos(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT u.operacion_id, p.estado, p.repartidor_id, p.conciliacion_estado, COALESCE(p.saldo_divoox, 0) AS saldo,
              u.creado_en < datetime('now', '-30 minutes') AS viejo
         FROM usos_saldo_divoox u
         LEFT JOIN pedidos p ON p.id = substr(u.operacion_id, 8)
        WHERE u.estado = 'apartado' AND u.operacion_id LIKE 'pedido:%'
          AND (p.estado = 'cancelado' OR p.conciliacion_estado IN ('conciliado', 'con_diferencia')
               OR (p.id IS NULL AND u.creado_en < datetime('now', '-30 minutes')))
        ORDER BY u.creado_en LIMIT 100`,
    )
    .all<{
      operacion_id: string;
      estado: string | null;
      repartidor_id: string | null;
      conciliacion_estado: string | null;
      saldo: number;
      viejo: number;
    }>();
  let n = 0;
  for (const r of results) {
    if (r.estado === 'cancelado' || !r.estado) {
      if (await liberarSaldoViaje(db, r.operacion_id, r.estado ? 'cancelado' : 'sin_pedido')) n++;
    } else if (r.repartidor_id) {
      const c = await cerrarSaldoDeViaje(db, {
        operacionId: r.operacion_id,
        conductorId: r.repartidor_id,
        maximo: Number(r.saldo),
        alTerminar: false,
      });
      if (c.monto) n++;
    }
  }
  return n;
}

export const TAREA_SALDO_CLIENTES = {
  nombre: 'saldo_clientes',
  critica: false,
  // Hasta 100 usos abiertos por vuelta (cuatro filas cada uno como mucho, más los consumos de sus
  // lotes) y, C-SALDO-MASIVO, una tanda de hasta tres cargas masivas en curso (50 clientes cada una,
  // lote + movimiento + aviso). Sin nada abierto, solo lee dos índices.
  escriturasEsperadas: 1_400,
  correr: async (env: Env, db: D1Database) =>
    (await barrerSaldos(db)) + (await continuarCargasMasivas(env, db)),
};

/**
 * C-SALDO-LOTES: una vez por hora, lo vencido deja su movimiento y salen los avisos de «vence en 3
 * días» y «vence hoy». Lee solo los índices parciales de lo que tiene algo por vencer o avisar.
 */
export const TAREA_SALDO_LOTES = {
  nombre: 'saldo_lotes',
  critica: false,
  cada: 'hora' as const,
  // Hasta 100 lotes vencidos (movimiento + consumo + el lote) y 400 marcas de aviso con sus avisos.
  // Hasta 6.000 lotes vencidos (movimiento, consumo y lote: 18.000) y 2.000 marcas de aviso con un aviso
  // por cliente (hasta 4.000 más).
  escriturasEsperadas: 22_000,
  correr: async (env: Env, db: D1Database) =>
    (await reintentarMigracionLotes(db)) +
    (await vencerLotes(db)) +
    (await avisarVencimientos(env, db)),
};

/**
 * Pieza «saldo_clientes» del canario: rojo si algún cliente quedó con saldo negativo (no puede pasar:
 * dos llaves lo impiden), si lo apartado no cuadra con su viaje (apartado en un viaje cerrado hace más
 * de una hora, o un uso cobrado sin su crédito al conductor) o si una revisión lleva días olvidada.
 */
/**
 * C-SEMAFORO-DICE-LA-CAUSA (3 dic 2026): lo que contó la última revisión de la pieza, para que la salud
 * diga POR QUÉ está en rojo (solo conteos, nada de personas).
 */
export let detalleSaldoClientes: Record<string, number> | null = null;

export async function saludSaldoClientes(db: D1Database): Promise<'ok' | 'espera' | 'error'> {
  const f = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM usos_saldo_divoox u INDEXED BY usos_saldo_divoox_estado
           LEFT JOIN operaciones o ON o.id = u.operacion_id
           WHERE u.estado = 'apartado' AND u.creado_en > datetime('now', '-30 days') AND o.estado_general IN ('terminada', 'cancelada', 'sin_conductor')
             AND o.actualizado_en < datetime('now', '-1 hour')) AS colgados,
         (SELECT COUNT(*) FROM usos_saldo_divoox u WHERE u.estado = 'cobrado' AND u.monto > 0
             AND u.cerrado_en > datetime('now', '-7 days')
             AND NOT EXISTS (SELECT 1 FROM movimientos m WHERE m.usuario_id = u.conductor_id AND m.referencia = 'saldo-divoox:' || u.operacion_id)) AS sin_credito,
         (SELECT COUNT(*) FROM usos_saldo_divoox u WHERE u.estado = 'en_revision'
             AND u.creado_en < datetime('now', '-7 days')
             -- C-SALUD-SIN-CUENTAS-DE-EJEMPLO (3 dic 2026): la revisión olvidada de una cuenta de prueba
             -- (un guion cortado en el sitio de pruebas) no es dinero real y no frena el semáforo.
             AND NOT EXISTS (SELECT 1 FROM usuarios x WHERE x.id = u.cliente_id AND x.es_prueba = 1)) AS olvidadas`,
    )
    .first<{ colgados: number; sin_credito: number; olvidadas: number }>();
  // Los clientes que se movieron en el último día (UN recorrido del índice de fecha): ninguno en
  // negativo y, C-SALDO-LOTES, sus lotes suman lo mismo que su libro (si ya tiene lotes).
  const c = await db
    .prepare(
      `SELECT COALESCE(SUM(s < 0), 0) AS negativos, COALESCE(SUM(hay AND s <> l), 0) AS lotes_descuadre,
              COALESCE(SUM(NOT hay), 0) AS sin_lotes,
              (SELECT valor FROM config WHERE clave = '${CLAVE_MIGRACION_LOTES}') AS migracion FROM (
         SELECT (SELECT COALESCE(SUM(m.monto), 0) FROM saldo_cliente_movimientos m
                  WHERE m.cliente_id = r.cliente_id AND m.moneda = r.moneda) AS s,
                (SELECT COALESCE(SUM(l.restante), 0) FROM saldo_cliente_lotes l
                  WHERE l.cliente_id = r.cliente_id AND l.moneda = r.moneda) AS l,
                EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = r.cliente_id) AS hay
           FROM (SELECT DISTINCT cliente_id, moneda FROM saldo_cliente_movimientos
                   INDEXED BY saldo_cliente_movimientos_fecha WHERE creado_en > datetime('now', '-1 day')) r)`,
    )
    .first<{
      negativos: number;
      lotes_descuadre: number;
      sin_lotes: number;
      migracion: string | null;
    }>();
  // El libro de Divoox cuadra con el saldo (C-LECTURAS-SALUD): cada uso cobrado de 7 días tiene su
  // asiento contra Divoox (índice `usos_saldo_divoox_cerrado`: estado + cerrado_en), cada prepago de 7
  // días su entrada (índice `saldo_cliente_movimientos_concepto`: concepto + creado_en) y nunca se
  // devolvió más prepago del que entró (índice parcial `libro_directo`). Arriba, «negativos» mira solo
  // los clientes que se movieron en el último día (índice `saldo_cliente_movimientos_fecha`) y suma su
  // libro por `saldo_cliente_movimientos_cliente`: la base ya no deja pasar un saldo negativo (disparador),
  // esto es la segunda llave. «colgados» mira los apartados de 30 días (un colgado se ve en rojo desde
  // la primera hora y el reloj lo cierra). Nada recorre las tablas enteras (prueba con 50.000).
  const l = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM usos_saldo_divoox u WHERE u.estado = 'cobrado' AND u.monto > 0
             AND u.cerrado_en > datetime('now', '-7 days')
             -- C-SALDO-LOTES: la parte de regalo más la de prepago es lo cobrado, ni un centavo menos.
             AND COALESCE((SELECT -SUM(x.monto) FROM libro x WHERE x.referencia IN
                   ('saldo-divoox:' || u.operacion_id || ':divoox', 'saldo-divoox:' || u.operacion_id || ':prepago')), 0) <> u.monto) AS sin_asiento,
         (SELECT COUNT(*) FROM saldo_cliente_movimientos m WHERE m.concepto = 'recarga'
             AND m.creado_en > datetime('now', '-7 days')
             AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = 'saldo-cliente-prepago:' || m.id)) AS sin_entrada,
         (SELECT COALESCE(SUM(monto), 0) FROM libro WHERE bolsillo = 'directo'
             AND concepto IN ('saldo_cliente_prepago_recibido', 'saldo_cliente_prepago_devuelto', 'saldo_cliente_prepago_usado')) AS neto`,
    )
    .first<{ sin_asiento: number; sin_entrada: number; neto: number }>();
  // C-SALDO-LOTES: ningún regalo vencido se queda sin barrer más de dos horas (índice parcial).
  const lt = await db
    .prepare(
      `SELECT COUNT(*) AS sin_vencer FROM saldo_cliente_lotes INDEXED BY saldo_cliente_lotes_vencer
        WHERE vence_en IS NOT NULL AND restante > 0 AND vence_en < datetime('now', '-2 hours')`,
    )
    .first<{ sin_vencer: number }>();
  const descuadre =
    Number(l?.sin_asiento ?? 0) > 0 ||
    Number(l?.sin_entrada ?? 0) > 0 ||
    Number(l?.neto ?? 0) < 0 ||
    Number(c?.lotes_descuadre ?? 0) > 0 ||
    // Clientes que se movieron con libro y sin lotes (un saldo de antes que no pasó) o la última pasada
    // a lotes falló (el reloj la reintenta cada hora).
    Number(c?.sin_lotes ?? 0) > 0 ||
    (c?.migracion != null && !/"ok":true/.test(c.migracion)) ||
    Number(lt?.sin_vencer ?? 0) > 0;
  const malos =
    (descuadre ? 1 : 0) +
    Number(c?.negativos ?? 0) +
    Number(f?.colgados ?? 0) +
    Number(f?.sin_credito ?? 0) +
    Number(f?.olvidadas ?? 0);
  detalleSaldoClientes =
    malos > 0
      ? {
          descuadre: descuadre ? 1 : 0,
          negativos: Number(c?.negativos ?? 0),
          colgados: Number(f?.colgados ?? 0),
          sinCredito: Number(f?.sin_credito ?? 0),
          revisionesOlvidadas: Number(f?.olvidadas ?? 0),
        }
      : null;
  // C-SEMAFORO-ESPERA-DUENO (11 dic 2026, Gerencia): una revisión de más de 7 días espera la decisión
  // del dueño (no es una rotura del dinero): se ve como «espera», con su conteo, y no pone el sitio en
  // 503. Todo lo demás (negativos, colgados, sin crédito, descuadre) sigue en rojo.
  const olvidadas = Number(f?.olvidadas ?? 0);
  if (malos === 0) return 'ok';
  return malos - olvidadas > 0 ? 'error' : 'espera';
}

/** Resumen para el panel: cuánto saldo hay en manos de los clientes y cuánto está apartado. */
export async function resumenSaldoClientes(db: D1Database) {
  const f = await db
    .prepare(
      // C-SALDO-LOTES: lo disponible son los lotes vigentes (un regalo vencido no cuenta aunque el reloj
      // todavía no lo haya barrido) más el libro de quien todavía no pasó a lotes.
      `SELECT (SELECT COALESCE(SUM(restante), 0) FROM saldo_cliente_lotes
                WHERE moneda = '${MONEDA_SALDO_DIVOOX}' AND restante > 0 AND (vence_en IS NULL OR vence_en > datetime('now')))
            -- Quien todavía no pasó a lotes: UNA agregación del libro por cliente, y la lista de clientes
            -- con lotes se arma una sola vez (NOT IN con subconsulta), no una búsqueda por movimiento.
            + (SELECT COALESCE(SUM(t.s), 0) FROM (SELECT m.cliente_id, SUM(m.monto) AS s
                                                    FROM saldo_cliente_movimientos m
                                                   WHERE m.moneda = '${MONEDA_SALDO_DIVOOX}'
                                                   GROUP BY m.cliente_id) t
                WHERE t.cliente_id NOT IN (SELECT l.cliente_id FROM saldo_cliente_lotes l)) AS disponible,
              (SELECT COALESCE(SUM(apartado), 0) FROM usos_saldo_divoox WHERE estado = 'apartado') AS apartado,
              (SELECT COUNT(*) FROM usos_saldo_divoox u WHERE u.estado = 'en_revision'
                AND ${SIN_COBRO_PENDIENTE('u.operacion_id')}) AS en_revision`,
    )
    .first<{ disponible: number; apartado: number; en_revision: number }>();
  return {
    disponible: Number(f?.disponible ?? 0),
    apartado: Number(f?.apartado ?? 0),
    enRevision: Number(f?.en_revision ?? 0),
    moneda: MONEDA_SALDO_DIVOOX,
  };
}
