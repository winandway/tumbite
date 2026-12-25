import { PORCENTAJES_GERENTE_FABRICA } from '@tumbite/compartido';
import { leerPorcentajes } from './gerentesZona';
import { distanciaKm } from '@tumbite/compartido';
import { type TipoOperador, tipoDe } from './tipoOperador';
import {
  anotarAccion,
  anotarEnAgente,
  type Agente,
  ciudadAgentes,
  type ExtraFondo,
} from './agentes';
import { hashClave, nuevoId, verificarClave } from './cripto';
import type { Env } from './env';
import { saldoLibro } from './internacional/libro';
import { notificar } from './notificaciones';
import {
  anotarFondoBs,
  esClaveFondoPropio,
  type ConstanciaFondo,
  sqlConstanciaLibre,
  auditarConstancia,
} from './fondoBsGerente';
import { bonoDeCarga, filasAnulacionPrepagada, reglasSaldoDe } from './saldoPrepagoGerente';
import { ErrorDatos } from './validar';
import { recargaVuelveAPendiente } from './ventaDeRecarga';

/**
 * Paquete E (30 nov 2026, orden de Richard por Gerencia: «haz la lista y hazlo») — todos los países
 * con prepago; arranca en Venezuela. Lo que le faltaba al Agente Divoox para operar como los agentes
 * de las billeteras grandes (ficha: docs/investigaciones-rea/2026-11-30-agente-divoox-operacion.md):
 *
 * - C-AGENTE-PIN: un PIN de 4 números confirma cada pago, venta y anulación (como el PIN de operador
 *   del agente de M-Pesa [DOC]). Cinco equivocados seguidos bloquean al agente hasta que el equipo lo
 *   revise.
 * - C-AGENTE-DESHACER: el agente anula una venta suya en sus primeros 10 minutos, si el conductor no
 *   gastó ese saldo. UNA sentencia; el disparador `ventas_saldo_agente_anula` mueve el dinero.
 * - C-AGENTE-CAJA y C-AGENTE-CIERRE: su caja (fondo, vendido en el día, la semana y el mes, efectivo y
 *   pago móvil, comisión y lo que debe liquidar) y el cierre del día en un toque.
 * - C-AGENTE-LIQUIDACION: la liquidación semanal (lunes a domingo en la hora de su ciudad), pagada con
 *   su referencia.
 * - C-AGENTE-ALERTAS: venta rara, el mismo conductor muchas veces y fondo bajo, en la bandeja del equipo.
 * - C-AGENTE-DOBLE-FIRMA: un fondo grande necesita la firma de otra persona del equipo.
 * - C-AGENTE-COMISION: la comisión se configura por ciudad y queda SIN VALOR hasta que Richard la
 *   decida. Sin valor, la comisión es cero y lo dice en palabras («Sin definir»).
 * - C-AGENTES-CERCA: «Agentes cerca de ti» en Driver, con su WhatsApp.
 */

export const MINUTOS_DESHACER = 10;
export const MAX_PIN_FALLIDOS = 5;
/** Desde este fondo (centavos) hace falta la firma de otra persona si la ciudad no fija otro. */
export const DOBLE_FIRMA_FABRICA = 50_000;
/** Ventas al mismo conductor en 24 horas que encienden la alerta. */
export const VENTAS_MISMO_CONDUCTOR = 3;
/** Una venta «rara»: tantas veces el promedio de las últimas del agente (con al menos 5 ventas). */
export const VECES_PROMEDIO_RARA = 3;
export const VENTAS_PARA_PROMEDIO = 5;

// ───────────────────────────── La hora de la ciudad ─────────────────────────────

/** «YYYY-MM-DD HH:MM:SS» en UTC, como guarda la base. */
const aSql = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** La fecha y la diferencia con UTC de un momento en la zona horaria de la ciudad. */
function local(tz: string, ahora: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ahora)
      .map((x) => [x.type, x.value]),
  );
  const y = Number(p.year);
  const m = Number(p.month);
  const d = Number(p.day);
  const comoUtc = Date.UTC(y, m - 1, d, Number(p.hour), Number(p.minute), Number(p.second));
  return { y, m, d, desfase: comoUtc - Math.floor(ahora.getTime() / 1000) * 1000 };
}

/**
 * Dónde empiezan el día, la semana (lunes) y el mes de la ciudad, en UTC para la base, y el día local
 * («2026-11-30») y el lunes de la semana.
 */
export function cortesLocales(tz: string, ahora = new Date()) {
  const { y, m, d, desfase } = local(tz, ahora);
  const medianoche = Date.UTC(y, m - 1, d);
  const diaSemana = (new Date(medianoche).getUTCDay() + 6) % 7; // lunes = 0
  const lunes = medianoche - diaSemana * 86_400_000;
  const primero = Date.UTC(y, m - 1, 1);
  return {
    dia: new Date(medianoche).toISOString().slice(0, 10),
    lunes: new Date(lunes).toISOString().slice(0, 10),
    desdeDia: aSql(medianoche - desfase),
    desdeSemana: aSql(lunes - desfase),
    desdeMes: aSql(primero - desfase),
    /** El lunes y el domingo (fin exclusivo) de la semana anterior, en UTC. */
    semanaPasada: {
      lunes: new Date(lunes - 7 * 86_400_000).toISOString().slice(0, 10),
      desde: aSql(lunes - 7 * 86_400_000 - desfase),
      hasta: aSql(lunes - desfase),
    },
  };
}

export async function zonaHorariaDe(db: D1Database, zonaId: string) {
  const z = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ zona_horaria: string }>();
  return z?.zona_horaria || 'America/Caracas';
}

// ───────────────────────────── C-AGENTE-PIN ─────────────────────────────

const PIN_VALIDO = /^\d{4}$/;
/** PIN que se adivinan primero: no se aceptan. */
const PIN_DEBIL = new Set([
  '0000',
  '1111',
  '2222',
  '3333',
  '4444',
  '5555',
  '6666',
  '7777',
  '8888',
  '9999',
  '1234',
  '4321',
  '0123',
  '9876',
]);

export async function tienePin(db: D1Database, agenteId: string) {
  const f = await db
    .prepare('SELECT pin_hash IS NOT NULL AS si FROM agentes WHERE id = ?')
    .bind(agenteId)
    .first<{ si: number }>();
  return Number(f?.si ?? 0) === 1;
}

/** Crear o cambiar el PIN. Para cambiarlo pide el actual. */
/** Un PIN nuevo: 4 números y que no sea de los que se adivinan primero. */
export function exigirPinNuevo(pin: string) {
  if (!PIN_VALIDO.test(pin)) throw new ErrorDatos('El PIN son 4 números.', 'pin', 422);
  if (PIN_DEBIL.has(pin))
    throw new ErrorDatos('Ese PIN es muy fácil de adivinar. Elige otro.', 'pin', 422);
}

export async function ponerPin(db: D1Database, a: Agente, pin: string, actual?: string) {
  exigirPinNuevo(pin);
  if (await tienePin(db, a.id)) await exigirPin(db, a, actual ?? '');
  await db
    .prepare('UPDATE agentes SET pin_hash = ?, pin_fallidos = 0 WHERE id = ?')
    .bind(await hashClave(`pin:${a.id}:${pin}`), a.id)
    .run();
  await anotarAccion(db, a.id, 'pin_puesto').catch((e: unknown) =>
    console.error('agente: registro del PIN', e),
  );
}

/**
 * Comprueba el PIN antes de mover dinero. Cinco equivocados seguidos bloquean los pagos y las ventas
 * (la misma marca que los códigos equivocados) y dejan la alerta para el equipo.
 */
export async function exigirPin(db: D1Database, a: Agente, pin: string | undefined) {
  // C-INTENTO-RESERVADO (24 dic 2026, auditoría): el intento se reserva en la misma sentencia que
  // comprueba el tope y el bloqueo, ANTES de comparar. Con «leer, comparar y después sumar», una
  // ráfaga de PIN a la vez leía toda el mismo contador y probaba muchos más de cinco.
  const r = await db
    .prepare(
      `UPDATE agentes SET pin_fallidos = pin_fallidos + 1
        WHERE id = ?1 AND pin_hash IS NOT NULL AND bloqueado_en IS NULL AND pin_fallidos < ?2
        RETURNING pin_hash, pin_fallidos, datetime('now') AS reservado_en`,
    )
    .bind(a.id, MAX_PIN_FALLIDOS)
    .first<{ pin_hash: string; pin_fallidos: number; reservado_en: string }>();
  if (!r) {
    // Sin reserva: no tiene PIN, está bloqueado o el contador ya llegó al tope. Si llegó al tope y la
    // marca no quedó (la petición que reservó el quinto se cortó), se pone aquí: el equipo lo ve
    // bloqueado y lo puede reactivar. Nunca queda rechazado sin aparecer como bloqueado.
    const f = await db
      .prepare(
        `UPDATE agentes SET bloqueado_en = CASE WHEN pin_hash IS NOT NULL AND pin_fallidos >= ?2
                                               THEN COALESCE(bloqueado_en, datetime('now'))
                                               ELSE bloqueado_en END
          WHERE id = ?1 RETURNING pin_hash`,
      )
      .bind(a.id, MAX_PIN_FALLIDOS)
      .first<{ pin_hash: string | null }>();
    if (!f?.pin_hash) throw new ErrorDatos('Primero crea tu PIN de 4 números.', 'pin_falta', 409);
    throw new ErrorDatos(
      'Tu panel está bloqueado. Habla con Divoox para reactivarlo.',
      'bloqueado',
      403,
    );
  }
  if (pin && PIN_VALIDO.test(pin) && (await verificarClave(`pin:${a.id}:${pin}`, r.pin_hash))) {
    // El acierto borra la cuenta, como siempre. Y si un segundo envío del mismo toque puso la marca
    // mientras este se comprobaba (llegó al tope con este intento reservado), la quita: solo una
    // marca puesta desde esta reserva; un bloqueo anterior ni siquiera deja reservar.
    await db
      .prepare(
        `UPDATE agentes SET pin_fallidos = 0,
                bloqueado_en = CASE WHEN bloqueado_en >= ?2 THEN NULL ELSE bloqueado_en END
          WHERE id = ?1`,
      )
      .bind(a.id, r.reservado_en)
      .run();
    return;
  }
  if (Number(r.pin_fallidos) >= MAX_PIN_FALLIDOS)
    await db
      .prepare(
        "UPDATE agentes SET bloqueado_en = COALESCE(bloqueado_en, datetime('now')) WHERE id = ?",
      )
      .bind(a.id)
      .run();
  const n = Number(r.pin_fallidos);
  await anotarAccion(db, a.id, 'pin_fallido', '', `intento ${n}`).catch(() => undefined);
  if (n >= MAX_PIN_FALLIDOS) {
    await alertaAgente(db, a, 'pin_bloqueado', '', `${MAX_PIN_FALLIDOS} PIN equivocados seguidos.`);
    throw new ErrorDatos(
      'Tu panel quedó bloqueado por varios PIN equivocados. Habla con Divoox para reactivarlo.',
      'bloqueado',
      403,
    );
  }
  // Texto fijo (C-INGLES-PRINCIPAL: tiene su traducción exacta).
  throw new ErrorDatos('PIN equivocado. Con cinco seguidos tu panel se bloquea.', 'pin', 401);
}

// ───────────────────────────── C-AGENTE-ALERTAS ─────────────────────────────

export type TipoAlertaAgente = 'venta_rara' | 'mismo_conductor' | 'fondo_bajo' | 'pin_bloqueado';

/** Una alerta por agente, tipo, objeto y día (la llave): repetir la causa no llena la bandeja. */
export async function alertaAgente(
  db: D1Database,
  a: Pick<Agente, 'id' | 'zona_id'>,
  tipo: TipoAlertaAgente,
  objeto: string,
  detalle: string,
) {
  const { dia } = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  await db
    .prepare(
      'INSERT OR IGNORE INTO agente_alertas (id, agente_id, tipo, objeto, dia, detalle) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(nuevoId(), a.id, tipo, objeto.slice(0, 80), dia, detalle.slice(0, 200))
    .run();
}

/** Después de cada venta: ¿el mismo conductor muchas veces? ¿un monto fuera de lo normal? */
export async function revisarVenta(
  db: D1Database,
  a: Agente,
  v: { conductorId: string; monto: number; ventaId: string },
) {
  const f = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ventas_saldo_agente x WHERE x.agente_id = ?1 AND x.conductor_id = ?2
             AND x.creado_en > datetime('now', '-1 day')
             AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = x.id)) AS mismas,
         (SELECT COUNT(*) FROM (SELECT 1 FROM ventas_saldo_agente WHERE agente_id = ?1 AND id <> ?3 ORDER BY creado_en DESC LIMIT 30)) AS previas,
         (SELECT AVG(monto) FROM (SELECT monto FROM ventas_saldo_agente WHERE agente_id = ?1 AND id <> ?3 ORDER BY creado_en DESC LIMIT 30)) AS promedio`,
    )
    .bind(a.id, v.conductorId, v.ventaId)
    .first<{ mismas: number; previas: number; promedio: number | null }>();
  const mismas = Number(f?.mismas ?? 0);
  if (mismas >= VENTAS_MISMO_CONDUCTOR)
    await alertaAgente(
      db,
      a,
      'mismo_conductor',
      v.conductorId,
      `${mismas} ventas al mismo conductor en 24 horas.`,
    );
  const promedio = Number(f?.promedio ?? 0);
  if (
    Number(f?.previas ?? 0) >= VENTAS_PARA_PROMEDIO &&
    promedio > 0 &&
    v.monto >= promedio * VECES_PROMEDIO_RARA
  )
    await alertaAgente(
      db,
      a,
      'venta_rara',
      v.ventaId,
      `Venta de $${(v.monto / 100).toFixed(2)}: ${VECES_PROMEDIO_RARA} veces o más su promedio ($${(promedio / 100).toFixed(2)}).`,
    );
}

export async function alertasAbiertas(db: D1Database, agenteId?: string) {
  const { results } = await db
    .prepare(
      `SELECT l.id, l.agente_id, a.nombre, l.tipo, l.objeto, l.dia, l.detalle, l.creado_en
         FROM agente_alertas l JOIN agentes a ON a.id = l.agente_id
        WHERE l.vista_en IS NULL ${agenteId ? 'AND l.agente_id = ?' : ''}
        ORDER BY l.creado_en DESC LIMIT 100`,
    )
    .bind(...(agenteId ? [agenteId] : []))
    .all<Record<string, string>>();
  return results.map((r) => ({
    id: r.id,
    agenteId: r.agente_id,
    agente: r.nombre,
    tipo: r.tipo as TipoAlertaAgente,
    dia: r.dia,
    detalle: r.detalle,
    creadoEn: r.creado_en,
  }));
}

export async function marcarAlertaVista(db: D1Database, id: string, autorId: string) {
  const r = await db
    .prepare(
      "UPDATE agente_alertas SET vista_en = datetime('now'), vista_por = ? WHERE id = ? AND vista_en IS NULL",
    )
    .bind(autorId, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa alerta ya se revisó.', undefined, 409);
}

// ───────────────────────────── C-AGENTE-DESHACER ─────────────────────────────

/**
 * Anula una venta del agente en sus primeros 10 minutos. UNA sentencia: solo entra si la venta es
 * suya, no se anuló antes, tiene menos de 10 minutos y el conductor todavía tiene ese saldo (no lo
 * gastó). El disparador quita el saldo y baja la deuda del agente.
 */
export async function deshacerVenta(
  env: Env,
  db: D1Database,
  a: Agente,
  p: { ventaId: string; motivo?: string; ip?: string },
) {
  const v = await db
    .prepare(
      `SELECT v.id, v.conductor_id, v.pais, v.moneda, v.monto,
              v.creado_en > datetime('now', ?) AS a_tiempo,
              EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id) AS anulada
         FROM ventas_saldo_agente v WHERE v.id = ? AND v.agente_id = ?`,
    )
    .bind(`-${MINUTOS_DESHACER} minutes`, p.ventaId, a.id)
    .first<{
      id: string;
      conductor_id: string;
      pais: string;
      moneda: string;
      monto: number;
      a_tiempo: number;
      anulada: number;
    }>();
  if (!v) throw new ErrorDatos('Esa venta no existe.', undefined, 404);
  if (Number(v.anulada)) throw new ErrorDatos('Esa venta ya se anuló.', undefined, 409);
  if (!Number(v.a_tiempo))
    throw new ErrorDatos(
      'Una venta solo se anula en sus primeros 10 minutos. Habla con Divoox.',
      undefined,
      409,
    );
  // C-SALDO-PREPAGO-GERENTE: si la venta fue prepago, el saldo vuelve a su caja en la misma tanda.
  // C-RECARGA-MONTO-RECIBIDO: si nació de una recarga por pago móvil, la recarga vuelve a la bandeja.
  const vuelve = recargaVuelveAPendiente(db, p.ventaId);
  const hechas = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO ventas_saldo_agente_anuladas (venta_id, agente_id, conductor_id, pais, moneda, monto, motivo)
       SELECT v.id, v.agente_id, v.conductor_id, v.pais, v.moneda, v.monto, ?3
         FROM ventas_saldo_agente v
        WHERE v.id = ?1 AND v.agente_id = ?2 AND v.creado_en > datetime('now', ?4)
          AND (SELECT COALESCE(SUM(l.monto), 0) FROM libro l
                WHERE l.cuenta_id = v.conductor_id AND l.bolsillo = 'prepago' AND l.pais = v.pais AND l.moneda = v.moneda) >= v.monto`,
      )
      .bind(p.ventaId, a.id, (p.motivo ?? '').trim().slice(0, 120), `-${MINUTOS_DESHACER} minutes`),
    ...filasAnulacionPrepagada(db, { ventaId: p.ventaId, agenteId: a.id }),
    ...(vuelve ? [vuelve] : []),
  ]);
  const r = hechas[0];
  const recargaPorConfirmar = Boolean(vuelve && hechas.at(-1)?.meta.changes);
  if (!r?.meta.changes) {
    if (
      await db
        .prepare('SELECT 1 FROM ventas_saldo_agente_anuladas WHERE venta_id = ?')
        .bind(p.ventaId)
        .first()
    )
      throw new ErrorDatos('Esa venta ya se anuló.', undefined, 409);
    throw new ErrorDatos(
      'El conductor ya usó ese saldo. La venta no se puede anular desde aquí. Habla con Divoox.',
      undefined,
      409,
    );
  }
  await anotarAccion(db, a.id, 'venta_anulada', v.conductor_id, String(v.monto), p.ip).catch(
    (e: unknown) => console.error('agente: registro de la anulación', e),
  );
  const usd = (Number(v.monto) / 100).toFixed(2);
  await notificar(env, db, { id: v.conductor_id, app: 'repartidor' }, (i) =>
    i === 'es'
      ? {
          titulo: 'Se anuló una recarga',
          cuerpo: `${a.nombre} anuló la recarga de $${usd}. Ese saldo ya no está en tu cuenta.${recargaPorConfirmar ? ' Tu pago sigue anotado: lo va a confirmar de nuevo con el monto que llegó.' : ''}`,
          canal: 'dinero',
        }
      : {
          titulo: 'A top-up was reversed',
          cuerpo: `${a.nombre} reversed the $${usd} top-up. That balance is no longer in your account.${recargaPorConfirmar ? ' Your payment is still on record: they will confirm it again with the amount that arrived.' : ''}`,
          canal: 'dinero',
        },
  ).catch((e: unknown) => console.error('agente: aviso de anulación', e));
  return {
    monto: Number(v.monto),
    saldoConductor: await saldoLibro(db, v.conductor_id, 'prepago', v.pais, v.moneda),
    recargaPorConfirmar,
  };
}

// ───────────────────────────── C-AGENTE-CAJA ─────────────────────────────

/**
 * C-AGENTE-COMISION-10 (Richard, 30 nov 2026): el agente gana el 10 % de todo el saldo que vende, de
 * fábrica en toda ciudad (también las nuevas). El equipo lo cambia a mano por ciudad y, si quiere, por
 * agente. En puntos básicos: 1000 = 10 %.
 */
export const COMISION_AGENTE_FABRICA_BP = PORCENTAJES_GERENTE_FABRICA.saldo * 100;

/** Comisión en centavos sobre un monto (sin valor = la de fábrica). */
export const comisionDe = (monto: number, bp: number | null) => {
  const b = bp ?? COMISION_AGENTE_FABRICA_BP;
  return b <= 0 ? 0 : Math.floor((monto * b) / 10_000);
};

/**
 * La comisión que rige para un agente: la del contrato de su Gerente (C-PORCENTAJE-POR-GERENTE: «lo
 * firmado manda», y así nunca cobra dos veces si su contrato ya la incluye), si no la suya, si no la
 * de su ciudad, si no la de fábrica.
 */
export async function comisionBpDe(db: D1Database, agenteId: string): Promise<number> {
  const f = await db
    .prepare(
      `SELECT COALESCE(gp.saldo * 100, a.comision_bp, c.comision_bp, ?2) AS bp FROM agentes a
         LEFT JOIN gerente_porcentajes gp ON gp.usuario_id = a.usuario_id
         LEFT JOIN agentes_ciudad c ON c.zona_id = a.zona_id WHERE a.id = ?1`,
    )
    // Sin valor propio ni de su ciudad: el «del saldo que vende (%)» del Gerente de Zona (una sola
    // fuente para el 10 %, que el equipo cambia en «Gerentes de Zona», porcentajes).
    .bind(agenteId, (await leerPorcentajes(db)).saldo * 100)
    .first<{ bp: number }>();
  return Number(f?.bp ?? COMISION_AGENTE_FABRICA_BP);
}

export async function sumasDesde(db: D1Database, agenteId: string, desde: string, hasta?: string) {
  const f = await db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(v.monto), 0) FROM ventas_saldo_agente v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3) AS vendido,
         (SELECT COUNT(*) FROM ventas_saldo_agente v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3
             AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id)) AS ventas,
         (SELECT COALESCE(SUM(n.monto), 0) FROM ventas_saldo_agente_anuladas n JOIN ventas_saldo_agente v ON v.id = n.venta_id
            WHERE n.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3) AS anulado,
         (SELECT COALESCE(SUM(v.monto), 0) FROM ventas_saldo_agente v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3
             AND v.medio = 'pago_movil' AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id)) AS pago_movil,
         -- C-VENTA-COMERCIO: lo vendido a sus comercios también es vendido (su comisión sale de ahí).
         (SELECT COALESCE(SUM(v.monto), 0) FROM ventas_saldo_comercio v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3) AS vendido_comercios,
         (SELECT COUNT(*) FROM ventas_saldo_comercio v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3) AS ventas_comercios,
         (SELECT COALESCE(SUM(v.monto), 0) FROM ventas_saldo_comercio v WHERE v.agente_id = ?1 AND v.creado_en >= ?2 AND v.creado_en < ?3
             AND v.medio = 'pago_movil') AS pago_movil_comercios,
         (SELECT COALESCE(SUM(c.monto), 0) FROM cobros_efectivo c WHERE c.agente_id = ?1 AND c.estado = 'pagado' AND c.pagado_en >= ?2 AND c.pagado_en < ?3) AS pagado,
         (SELECT COUNT(*) FROM cobros_efectivo c WHERE c.agente_id = ?1 AND c.estado = 'pagado' AND c.pagado_en >= ?2 AND c.pagado_en < ?3) AS pagos`,
    )
    .bind(agenteId, desde, hasta ?? '9999-12-31')
    .first<Record<string, number>>();
  const vendido =
    Number(f?.vendido ?? 0) - Number(f?.anulado ?? 0) + Number(f?.vendido_comercios ?? 0);
  const pagoMovil = Number(f?.pago_movil ?? 0) + Number(f?.pago_movil_comercios ?? 0);
  return {
    vendido,
    ventas: Number(f?.ventas ?? 0) + Number(f?.ventas_comercios ?? 0),
    anulado: Number(f?.anulado ?? 0),
    pagoMovil,
    efectivo: vendido - pagoMovil,
    pagado: Number(f?.pagado ?? 0),
    pagos: Number(f?.pagos ?? 0),
  };
}

/**
 * La caja del agente: su fondo, lo que debe, lo vendido en el día, la semana y el mes (de su ciudad),
 * cómo se lo pagaron, la comisión de la semana (C-AGENTE-COMISION-10) y lo que tiene que liquidar.
 */
export async function cajaAgente(db: D1Database, a: Agente) {
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const bp = await comisionBpDe(db, a.id);
  const cortes = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const saldos = await db
    .prepare(
      `SELECT (SELECT COALESCE(SUM(monto), 0) FROM agente_libro WHERE agente_id = ?1 AND cuenta = 'fondo') AS fondo,
              (SELECT COALESCE(SUM(monto), 0) FROM agente_libro WHERE agente_id = ?1 AND cuenta = 'deuda') AS deuda,
              (SELECT 1 FROM agente_cierres WHERE agente_id = ?1 AND dia = ?2) AS cerrado`,
    )
    .bind(a.id, cortes.dia)
    .first<{ fondo: number; deuda: number; cerrado: number | null }>();
  const [dia, semana, mes] = await Promise.all([
    sumasDesde(db, a.id, cortes.desdeDia),
    sumasDesde(db, a.id, cortes.desdeSemana),
    sumasDesde(db, a.id, cortes.desdeMes),
  ]);
  const deuda = Number(saldos?.deuda ?? 0);
  const comisionSemana = comisionDe(semana.vendido, bp);
  return {
    moneda: ciudad.moneda,
    pagaEn: ciudad.pagaEn,
    dia: cortes.dia,
    cerradoHoy: Boolean(saldos?.cerrado),
    fondo: Number(saldos?.fondo ?? 0),
    deuda,
    hoy: dia,
    semana,
    mes,
    comision: { definida: true, bp, semana: comisionSemana },
    // Lo que entrega a Divoox: lo vendido que debe, menos su comisión si la hay.
    porLiquidar: Math.max(0, deuda - comisionSemana),
  };
}

// ───────────────────────────── C-AGENTE-CIERRE ─────────────────────────────

/** El cierre del día en un toque: una foto de su caja de hoy. Repetirlo devuelve la misma. */
export async function cerrarDia(db: D1Database, a: Agente) {
  const caja = await cajaAgente(db, a);
  await db
    .prepare(
      `INSERT OR IGNORE INTO agente_cierres (agente_id, dia, fondo, deuda, pagado, pagos, vendido, ventas, efectivo, pago_movil, anulado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      a.id,
      caja.dia,
      caja.fondo,
      caja.deuda,
      caja.hoy.pagado,
      caja.hoy.pagos,
      caja.hoy.vendido,
      caja.hoy.ventas,
      caja.hoy.efectivo,
      caja.hoy.pagoMovil,
      caja.hoy.anulado,
    )
    .run();
  return cierreDe(db, a.id, caja.dia);
}

async function cierreDe(db: D1Database, agenteId: string, dia: string) {
  const f = await db
    .prepare('SELECT * FROM agente_cierres WHERE agente_id = ? AND dia = ?')
    .bind(agenteId, dia)
    .first<Record<string, number | string>>();
  if (!f) return null;
  return {
    dia: String(f.dia),
    fondo: Number(f.fondo),
    deuda: Number(f.deuda),
    pagado: Number(f.pagado),
    pagos: Number(f.pagos),
    vendido: Number(f.vendido),
    ventas: Number(f.ventas),
    efectivo: Number(f.efectivo),
    pagoMovil: Number(f.pago_movil),
    anulado: Number(f.anulado),
    creadoEn: String(f.creado_en),
  };
}

export async function cierresDe(db: D1Database, agenteId: string) {
  const { results } = await db
    .prepare('SELECT dia FROM agente_cierres WHERE agente_id = ? ORDER BY dia DESC LIMIT 14')
    .bind(agenteId)
    .all<{ dia: string }>();
  const lista = [];
  for (const r of results) lista.push(await cierreDe(db, agenteId, r.dia));
  return lista.filter((x) => x != null);
}

// ───────────────────────────── C-AGENTE-LIQUIDACION ─────────────────────────────

/**
 * La liquidación de la semana pasada (lunes a domingo, hora de su ciudad) nace sola la primera vez
 * que alguien mira la caja o la lista: una fila por semana (la llave), solo si vendió algo.
 */
export async function asegurarLiquidacion(db: D1Database, agenteId: string, zonaId: string) {
  const c = cortesLocales(await zonaHorariaDe(db, zonaId));
  const s = await sumasDesde(db, agenteId, c.semanaPasada.desde, c.semanaPasada.hasta);
  if (s.vendido <= 0 && s.anulado <= 0) return;
  const bp = await comisionBpDe(db, agenteId);
  // C-SALDO-PREPAGO-GERENTE: con saldo prepago no hay nada que entregar (ya lo pagó al cargar) y la
  // comisión va como diga el ajuste de su ciudad: a) se suma a su saldo para vender, b) queda pendiente
  // para pagarla aparte, c) ninguna (la recibió como descuento al cargar).
  const reglas = await reglasSaldoDe(db, agenteId);
  const comision =
    reglas.prepago && reglas.modo === 'descuento_carga' ? 0 : comisionDe(s.vendido, bp);
  const aLiquidar = reglas.prepago ? 0 : s.vendido - comision;
  const semana = c.semanaPasada.lunes;
  const sentencias = [
    db
      .prepare(
        `INSERT OR IGNORE INTO agente_liquidaciones (id, agente_id, semana, vendido, anulado, comision, comision_bp, a_liquidar)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(nuevoId(), agenteId, semana, s.vendido, s.anulado, comision, bp, aLiquidar),
  ];
  if (reglas.prepago && reglas.modo === 'sumar_saldo')
    sentencias.push(
      // Una sola vez por semana (la referencia no se repite).
      db
        .prepare(
          `INSERT OR IGNORE INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo, autor_id)
           SELECT 'al-com-' || l.id, l.agente_id, 'fondo', l.comision, 'comision_saldo', 'comision-saldo:' || l.id,
                  'Comisión de la semana ' || l.semana, 'sistema'
             FROM agente_liquidaciones l WHERE l.agente_id = ? AND l.semana = ? AND l.comision > 0`,
        )
        .bind(agenteId, semana),
    );
  if (reglas.prepago && reglas.modo !== 'pago_aparte')
    sentencias.push(
      db
        .prepare(
          `UPDATE agente_liquidaciones SET estado = 'pagada', pagada_en = datetime('now'), pagada_por = 'sistema',
                  referencia = ? WHERE agente_id = ? AND semana = ? AND estado = 'pendiente'`,
        )
        .bind(
          reglas.modo === 'sumar_saldo' ? 'SUMADA-AL-SALDO' : 'DESCUENTO-EN-LA-CARGA',
          agenteId,
          semana,
        ),
    );
  await db.batch(sentencias);
}

export async function liquidacionesDe(db: D1Database, agenteId: string) {
  const { results } = await db
    .prepare('SELECT * FROM agente_liquidaciones WHERE agente_id = ? ORDER BY semana DESC LIMIT 26')
    .bind(agenteId)
    .all<Record<string, string | number | null>>();
  return results.map((r) => ({
    id: String(r.id),
    semana: String(r.semana),
    vendido: Number(r.vendido),
    anulado: Number(r.anulado),
    comision: Number(r.comision),
    comisionDefinida: r.comision_bp != null,
    aLiquidar: Number(r.a_liquidar),
    estado: String(r.estado) as 'pendiente' | 'pagada',
    referencia: r.referencia == null ? null : String(r.referencia),
    pagadaEn: r.pagada_en == null ? null : String(r.pagada_en),
  }));
}

/**
 * El equipo marca pagada la liquidación con su referencia: en el mismo trabajo baja la deuda del
 * agente (entrega con ese comprobante) y, si hay comisión, se la descuenta. Nunca baja más de lo que
 * debe; la referencia no se repite.
 */
export async function pagarLiquidacion(
  db: D1Database,
  p: { agenteId: string; liquidacionId: string; referencia: string; autorId: string },
) {
  const l = await db
    .prepare('SELECT * FROM agente_liquidaciones WHERE id = ? AND agente_id = ?')
    .bind(p.liquidacionId, p.agenteId)
    .first<{ estado: string; a_liquidar: number; comision: number; semana: string }>();
  if (!l) throw new ErrorDatos('Esa liquidación no existe.', undefined, 404);
  if (l.estado === 'pagada')
    throw new ErrorDatos('Esa liquidación ya está pagada.', undefined, 409);
  const referencia = p.referencia.toUpperCase().replace(/\s+/g, '');
  if (referencia.length < 3)
    throw new ErrorDatos('Escribe la referencia del pago.', 'referencia', 422);
  const deuda = await db
    .prepare(
      "SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'deuda'",
    )
    .bind(p.agenteId)
    .first<{ s: number }>();
  let queda = Number(deuda?.s ?? 0);
  // La comisión: el agente se la queda de lo vendido (baja su deuda sin que viaje dinero).
  if (Number(l.comision) > 0 && queda > 0) {
    const c = Math.min(Number(l.comision), queda);
    await db
      .prepare(
        `INSERT OR IGNORE INTO agente_libro (id, agente_id, cuenta, monto, concepto, referencia, motivo, autor_id)
         VALUES (?, ?, 'deuda', ?, 'comision_agente', ?, ?, ?)`,
      )
      .bind(
        nuevoId(),
        p.agenteId,
        -c,
        `comision:${p.liquidacionId}`,
        `Semana ${l.semana}`,
        p.autorId,
      )
      .run();
    queda -= c;
  }
  const entrega = Math.min(Number(l.a_liquidar), queda);
  if (entrega > 0)
    await anotarEnAgente(db, {
      agenteId: p.agenteId,
      concepto: 'entrega',
      monto: entrega,
      comprobante: referencia,
      motivo: `Liquidación semana ${l.semana}`,
      autorId: p.autorId,
    });
  const r = await db
    .prepare(
      `UPDATE agente_liquidaciones SET estado = 'pagada', referencia = ?, pagada_en = datetime('now'), pagada_por = ?
        WHERE id = ? AND estado = 'pendiente'`,
    )
    .bind(referencia, p.autorId, p.liquidacionId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa liquidación ya está pagada.', undefined, 409);
  return { entregado: entrega };
}

// ───────────────────────────── C-AGENTE-DOBLE-FIRMA ─────────────────────────────

export async function dobleFirmaDesde(db: D1Database, zonaId: string) {
  const f = await db
    .prepare('SELECT doble_firma_desde FROM agentes_ciudad WHERE zona_id = ?')
    .bind(zonaId)
    .first<{ doble_firma_desde: number | null }>();
  return f?.doble_firma_desde == null ? DOBLE_FIRMA_FABRICA : Number(f.doble_firma_desde);
}

/** Un fondo grande queda esperando la firma de OTRA persona del equipo. */
export async function pedirFondoGrande(
  db: D1Database,
  p: {
    agenteId: string;
    monto: number;
    comprobante: string;
    motivo: string;
    autorId: string;
    extra?: ExtraFondo;
    /** C-GERENTE-DOS-CAJAS: a qué caja entra al firmarse (por omisión, el saldo para vender). */
    caja?: 'pagar' | 'vender';
    constancia?: ConstanciaFondo;
  },
) {
  const comprobante = p.comprobante.toUpperCase().replace(/\s+/g, '');
  const usado = await db
    .prepare('SELECT 1 FROM agente_libro WHERE referencia = ?')
    .bind(`fondo:${p.agenteId}:${comprobante}`)
    .first();
  if (usado)
    throw new ErrorDatos(
      'Ese comprobante ya se usó para este Gerente de Zona. Escribe el número del pago nuevo.',
      'comprobante',
      409,
    );
  const id = nuevoId();
  const condicion = p.constancia
    ? `WHERE ${sqlConstanciaLibre} AND NOT EXISTS (
         SELECT 1 FROM gerente_fondo_bs WHERE referencia = 'fondo-bs:' || ?2 || ':' || ?4)`
    : '';
  const insertar = db
    .prepare(
      `INSERT OR IGNORE INTO agente_fondos_por_firmar (id, agente_id, monto, comprobante, motivo, pedido_por, captura, bolivares, tasa, caja)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 ${condicion}`,
    )
    .bind(
      id,
      p.agenteId,
      p.monto,
      comprobante,
      p.motivo.trim().slice(0, 120),
      p.autorId,
      p.extra?.captura ?? null,
      p.extra?.bolivares ?? null,
      p.extra?.tasa ?? null,
      p.caja ?? 'vender',
      ...(p.constancia ? [p.constancia.archivo] : []),
    );
  const r = p.constancia
    ? (await db.batch([insertar, auditarConstancia(db, id, p.constancia.datos, true)]))[0]
    : await insertar.run();
  if (!r?.meta.changes)
    throw new ErrorDatos('Ese comprobante ya está esperando su segunda firma.', 'comprobante', 409);
  return id;
}

export async function fondosPorFirmar(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT f.id, f.agente_id, a.nombre, f.monto, f.comprobante, f.motivo, f.pedido_por, f.creado_en,
              f.caja, f.bolivares, f.captura, z.nombre AS ciudad
         FROM agente_fondos_por_firmar f JOIN agentes a ON a.id = f.agente_id
         LEFT JOIN zonas z ON z.id = a.zona_id
        WHERE f.estado = 'pendiente' ORDER BY f.creado_en LIMIT 50`,
    )
    .all<Record<string, string | number>>();
  return results.map((r) => ({
    id: String(r.id),
    agenteId: String(r.agente_id),
    agente: String(r.nombre),
    monto: Number(r.monto),
    comprobante: String(r.comprobante),
    motivo: String(r.motivo),
    pedidoPor: String(r.pedido_por),
    creadoEn: String(r.creado_en),
    caja: r.caja === 'pagar' ? ('pagar' as const) : ('vender' as const),
    bolivares: r.bolivares == null ? null : Number(r.bolivares),
    /** C-FONDO-PROPIO-GERENTE: lo pone el Gerente de su cuenta; no hay captura que revisar. */
    propio: r.caja === 'pagar' && !r.captura && esClaveFondoPropio(String(r.comprobante)),
    /** C-TARJETA-POR-CASO: la ciudad del agente, para la tarjeta y el filtro. */
    ciudad: r.ciudad == null ? null : String(r.ciudad),
  }));
}

/** La segunda firma: nunca de quien lo pidió. Firmado, el fondo entra al libro con su comprobante. */
export async function firmarFondo(
  db: D1Database,
  p: { id: string; autorId: string; aprobar: boolean },
) {
  const f = await db
    .prepare("SELECT * FROM agente_fondos_por_firmar WHERE id = ? AND estado = 'pendiente'")
    .bind(p.id)
    .first<{
      agente_id: string;
      monto: number;
      comprobante: string;
      motivo: string;
      pedido_por: string;
      captura: string | null;
      bolivares: number | null;
      tasa: number | null;
      caja: string | null;
    }>();
  if (!f) throw new ErrorDatos('Ese fondo ya no espera firma.', undefined, 404);
  if (f.pedido_por === p.autorId)
    throw new ErrorDatos(
      'La segunda firma tiene que ser de otra persona del equipo.',
      undefined,
      403,
    );
  if (
    p.aprobar &&
    f.caja === 'pagar' &&
    f.bolivares != null &&
    !f.captura &&
    esClaveFondoPropio(f.comprobante)
  ) {
    const conConstancia = await db
      .prepare(
        `SELECT 1 FROM auditoria_admin WHERE objeto = ? AND accion = 'agente.fondo_bs.pedir_firma'
         AND json_valid(despues_json) AND json_extract(despues_json, '$.fondo') = ?
         AND json_extract(despues_json, '$.constancia') IS NOT NULL`,
      )
      .bind(`agente:${f.agente_id}`, p.id)
      .first();
    if (conConstancia) {
      const bs = await anotarFondoBs(db, {
        agenteId: f.agente_id,
        concepto: 'carga',
        bolivares: Number(f.bolivares),
        comprobante: f.comprobante,
        motivo: f.motivo,
        autorId: p.autorId,
        captura: null,
        propio: true,
        firmaConConstancia: p.id,
      });
      return { fondoBs: bs.disponible, origen: 'propio', auditado: true };
    }
  }
  const r = await db
    .prepare(
      `UPDATE agente_fondos_por_firmar SET estado = ?, firmado_por = ?, firmado_en = datetime('now')
        WHERE id = ? AND estado = 'pendiente' AND pedido_por <> ?`,
    )
    .bind(p.aprobar ? 'firmado' : 'rechazado', p.autorId, p.id, p.autorId)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese fondo ya no espera firma.', undefined, 409);
  if (!p.aprobar) return null;
  // C-GERENTE-DOS-CAJAS: el fondo en bolívares entra tal cual a la caja para pagar conductores.
  if (f.caja === 'pagar' && f.bolivares != null) {
    const propio = !f.captura && esClaveFondoPropio(f.comprobante);
    const bs = await anotarFondoBs(db, {
      agenteId: f.agente_id,
      concepto: 'carga',
      bolivares: Number(f.bolivares),
      comprobante: f.comprobante,
      motivo: f.motivo || 'Fondo con doble firma',
      autorId: p.autorId,
      captura: f.captura,
      propio,
    });
    return { fondoBs: bs.disponible, ...(propio ? { origen: 'propio' as const } : {}) };
  }
  const saldos = await anotarEnAgente(db, {
    agenteId: f.agente_id,
    concepto: 'fondo',
    monto: Number(f.monto),
    comprobante: f.comprobante,
    motivo: f.motivo || 'Fondo con doble firma',
    autorId: p.autorId,
    extra: { captura: f.captura, bolivares: f.bolivares, tasa: f.tasa },
  });
  // C-SALDO-PREPAGO-GERENTE (c): con «descuento en la carga», su comisión llega junto con la carga.
  await bonoDeCarga(db, {
    agenteId: f.agente_id,
    comprobante: f.comprobante,
    pagado: Number(f.monto),
    bp: await comisionBpDe(db, f.agente_id),
    autorId: p.autorId,
  });
  return saldos;
}

// ───────────────────────────── C-AGENTES-CERCA ─────────────────────────────

/** Solo los dígitos de un teléfono para el enlace de WhatsApp (sin «+», sin espacios). */
export const whatsappDe = (telefono: string | null) => {
  const d = String(telefono ?? '').replace(/\D/g, '');
  return d.length >= 8 ? `https://wa.me/${d}` : null;
};

/**
 * «Equipo Divoox de tu ciudad» en Driver (antes «Gerentes de Zona cerca de ti»): los Gerentes de Zona
 * activos de la ciudad del conductor (solo si la ciudad tiene el servicio encendido) y, desde el 15 dic
 * 2026 (C-EQUIPO-CIUDAD-DRIVER, Loriana en Valencia: «solo sale el WhatsApp de José»), también los
 * Gerentes de Operaciones activos de esa ciudad que atienden su tipo de vehículo, cada uno con su
 * WhatsApp. Del más cercano al más lejano según la última ubicación del conductor; el equipo de
 * operaciones va después de su Gerente (no tiene local propio).
 */
export async function agentesCerca(db: D1Database, conductorId: string) {
  const f = await db
    .prepare(
      'SELECT COALESCE(r.zona_id, u.zona_id) AS zona_id, r.lat, r.lng FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?',
    )
    .bind(conductorId)
    .first<{ zona_id: string | null; lat: number | null; lng: number | null }>();
  if (!f?.zona_id) return { disponible: false, agentes: [] };
  const ciudad = await ciudadAgentes(db, f.zona_id);
  if (!ciudad.activo) return { disponible: false, agentes: [] };
  const [gerentes, operadores, vehiculos] = await db.batch([
    db
      .prepare(
        `SELECT a.id, a.nombre, a.direccion, a.horario, a.telefono, a.lat, a.lng FROM agentes a
          WHERE a.zona_id = ? AND a.estado = 'activo' AND (a.telefono IS NOT NULL OR a.clave_hash IS NOT NULL) AND a.bloqueado_en IS NULL
          LIMIT 50`,
      )
      .bind(f.zona_id),
    db
      .prepare(
        `SELECT o.id, o.nombre, o.telefono, COALESCE(o.vehiculo, '') AS vehiculo, a.nombre AS gerente
           FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
          WHERE a.zona_id = ? AND a.estado = 'activo' AND a.bloqueado_en IS NULL
            AND o.estado = 'activo' AND o.bloqueado_en IS NULL
          LIMIT 50`,
      )
      .bind(f.zona_id),
    db
      .prepare(
        `SELECT tipo, carroceria FROM vehiculos
          WHERE conductor_id = ? AND estado NOT IN ('rechazado', 'retirado') LIMIT 20`,
      )
      .bind(conductorId),
  ]);
  type FilaGerente = {
    id: string;
    nombre: string;
    direccion: string;
    horario: string;
    telefono: string | null;
    lat: number | null;
    lng: number | null;
  };
  type FilaOperador = {
    id: string;
    nombre: string;
    telefono: string;
    vehiculo: string;
    gerente: string;
  };
  // El mismo reparto que la venta (C-GERENTE-POR-CIUDAD): quien no tiene vehículo motorizado le toca a todos.
  const tipos = ((vehiculos?.results ?? []) as { tipo: string; carroceria: string | null }[])
    .map(tipoDe)
    .filter(Boolean);
  const leToca = (v: string) => !v || tipos.length === 0 || tipos.includes(v as TipoOperador);
  const yo = f.lat != null && f.lng != null ? { lat: Number(f.lat), lng: Number(f.lng) } : null;
  const agentes = ((gerentes?.results ?? []) as FilaGerente[])
    .map((a) => ({
      nombre: a.nombre,
      papel: 'gerente' as const,
      direccion: a.direccion,
      horario: a.horario,
      whatsapp: whatsappDe(a.telefono),
      lat: a.lat == null ? null : Number(a.lat),
      lng: a.lng == null ? null : Number(a.lng),
      distanciaKm:
        yo && a.lat != null && a.lng != null
          ? Math.round(distanciaKm(yo, { lat: Number(a.lat), lng: Number(a.lng) }) * 10) / 10
          : null,
    }))
    .sort(
      (x, y) =>
        (x.distanciaKm ?? Number.POSITIVE_INFINITY) - (y.distanciaKm ?? Number.POSITIVE_INFINITY) ||
        x.nombre.localeCompare(y.nombre),
    );
  const equipo = ((operadores?.results ?? []) as FilaOperador[])
    .filter((o) => leToca(o.vehiculo) && whatsappDe(o.telefono))
    .map((o) => ({
      nombre: o.nombre,
      papel: 'operaciones' as const,
      vehiculo: (o.vehiculo || null) as TipoOperador | null,
      direccion: '',
      horario: '',
      whatsapp: whatsappDe(o.telefono),
      lat: null,
      lng: null,
      distanciaKm: null,
    }))
    .sort((x, y) => x.nombre.localeCompare(y.nombre));
  const todos = [...agentes, ...equipo];
  return { disponible: todos.length > 0, agentes: todos };
}
