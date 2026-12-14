import { type ServicioFinanciero, calcularComision } from '@tumbite/compartido';
import {
  CUENTA_TUMBITE,
  saldoLibro,
  sentenciaDescontar,
  sentenciaLibro,
} from '../internacional/libro';
import { prepararComision } from '../creditoConductor';
import { saldoRetirable } from '../retiros';
import { ErrorDatos } from '../validar';
import { politicaVigente } from './politicas';
import { baseComisionConInvitada, fundadorDeOperacion, sinCobroVigente } from '../fundador';
import { puntosDeOperacion } from '../esperaPuntos';
import { aplicarRachaAViaje } from '../racha';

/**
 * Divoox · Fase 4: modalidad PREPAGO de conductores, reutilizable por cualquier servicio
 * (C-FIN-CONDUCTOR). Food en cobro directo ya la consulta (C-FOOD-POLITICAS, `comisionFood`); sin
 * política aprobada, Food sigue con la comisión del país.
 *
 * - Solo rige si hay una política del servicio y del mercado con la revisión legal y comercial
 *   APROBADA (sin eso, `politicaVigente` no la elige y no se cobra nada).
 * - Se cobra por operación realizada (nunca por ver pedidos), del bolsillo `prepago` del libro.
 * - El prepago está separado de las ganancias: las ganancias viven en `movimientos` (lo único que se
 *   puede retirar) y el prepago en el libro (nunca se retira como ganancia).
 */

export type ContextoConductor = {
  servicio: ServicioFinanciero;
  pais: string;
  ciudad?: string | null;
  moneda: string;
};

/** El servicio financiero de un viaje (el mismo que usan la oferta y el aceptar). */
export const servicioFinancieroViaje = (servicioId: string): ServicioFinanciero =>
  // C-CARGA: Carga cobra como Carro (vehículo de cuatro ruedas).
  servicioId === 'carro' || servicioId === 'carga' ? 'car' : 'ride';

/**
 * C-COMISION-MONEDA (13 nov 2026, Venezuela y todos): las monedas en que rige una política de
 * prepago de conductores aprobada para ese servicio y ese país. Vacío = el país no cobra por
 * prepago (EE. UU. sigue con Stripe Connect).
 */
export async function monedasConComision(
  db: D1Database,
  servicio: ServicioFinanciero,
  pais: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT upper(moneda) AS moneda FROM politicas_financieras
        WHERE servicio = ? AND tipo_cuenta = 'conductor' AND modalidad = 'prepago' AND activa = 1
          AND revision_legal_aprobada = 1 AND pais IN (?, '*')
          AND (vigente_hasta IS NULL OR vigente_hasta > datetime('now'))`,
    )
    .bind(servicio, pais)
    .all<{ moneda: string }>();
  return results.map((r) => r.moneda);
}

/**
 * La trampa de moneda: la política de comisión exige la MISMA moneda que el viaje. Si el país cobra
 * por prepago pero no en la moneda de esta ciudad, ningún viaje cobraría comisión y nadie se
 * enteraría. Por eso la tarifa o el encendido se rechazan con un mensaje claro.
 */
export async function exigirComisionEnMoneda(
  db: D1Database,
  servicioId: string,
  zona: { pais: string; moneda: string },
): Promise<void> {
  const monedas = await monedasConComision(db, servicioFinancieroViaje(servicioId), zona.pais);
  if (monedas.length && !monedas.includes(zona.moneda.toUpperCase()))
    throw new ErrorDatos(
      `En este país la comisión de los conductores está en ${monedas.join(', ')} y esta ciudad cobra en ${zona.moneda.toUpperCase()}. Crea la política de comisión en ${zona.moneda.toUpperCase()} antes de activar el servicio.`,
      'moneda',
      409,
    );
}

/** Cuánto cobraría Divoox por una operación de `valor` (0 si no hay política que rija). */
export async function comisionConductor(
  db: D1Database,
  c: ContextoConductor & { valor: number },
): Promise<{ politicaId: string; monto: number } | null> {
  const pol = await politicaVigente(db, {
    servicio: c.servicio,
    tipoCuenta: 'conductor',
    pais: c.pais,
    ciudad: c.ciudad ?? null,
    moneda: c.moneda,
  });
  if (!pol || pol.modalidad !== 'prepago') return null;
  return {
    politicaId: pol.id,
    monto: calcularComision(pol.regla, {
      unidades: 1,
      valor: c.valor,
      descuentoPb: pol.descuentoPb,
    }),
  };
}

/**
 * Cobra la comisión de UNA operación al prepago del conductor: solo si alcanza (nunca negativo) y una
 * sola vez por operación (referencia única). Devuelve si se cobró y cuánto.
 */
export async function cobrarComisionConductor(
  db: D1Database,
  p: ContextoConductor & { conductorId: string; operacionRef: string; valor: number },
): Promise<{
  cobrado: boolean;
  monto: number;
  motivo?: 'sin_politica' | 'saldo_insuficiente' | 'ya_cobrada';
}> {
  const ref = `comision_conductor:${p.servicio}:${p.operacionRef}`;
  // C-PROMO-CONDUCTOR-FUNDADOR: en sus días sin cobro (Bronce) Divoox no le cobra nada.
  if (await sinCobroVigente(db, p.conductorId))
    return { cobrado: false, monto: 0, motivo: 'sin_politica' };
  const ya = await db
    .prepare('SELECT 1 FROM libro WHERE referencia = ?')
    .bind(`${ref}:prepago`)
    .first();
  const c = await comisionConductor(db, p);
  if (!c || c.monto <= 0) return { cobrado: false, monto: 0, motivo: 'sin_politica' };
  if (ya) return { cobrado: true, monto: c.monto, motivo: 'ya_cobrada' };
  await db.batch([
    sentenciaDescontar(db, {
      cuentaId: p.conductorId,
      bolsillo: 'prepago',
      pais: p.pais,
      moneda: p.moneda,
      monto: c.monto,
      concepto: `comision_conductor:${p.servicio}`,
      referencia: `${ref}:prepago`,
    }),
    db
      .prepare(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'comisiones', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      )
      .bind(
        crypto.randomUUID(),
        CUENTA_TUMBITE,
        p.pais,
        p.moneda,
        c.monto,
        `comision_conductor:${p.servicio}`,
        `${ref}:divoox`,
        `${ref}:prepago`,
      ),
  ]);
  const ok = await db
    .prepare('SELECT 1 FROM libro WHERE referencia = ?')
    .bind(`${ref}:prepago`)
    .first();
  return ok
    ? { cobrado: true, monto: c.monto }
    : { cobrado: false, monto: c.monto, motivo: 'saldo_insuficiente' };
}

/** Los saldos del conductor, SEPARADOS: lo que paga comisiones y lo que puede retirar. */
export async function saldosConductor(
  db: D1Database,
  conductorId: string,
  pais: string,
  moneda: string,
) {
  const [prepago, reservado, retirable, ganado] = await Promise.all([
    saldoLibro(db, conductorId, 'prepago', pais, moneda),
    saldoLibro(db, conductorId, 'reservado', pais, moneda),
    saldoRetirable(db, conductorId),
    db
      .prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?')
      .bind(conductorId)
      .first<{ s: number }>(),
  ]);
  return {
    /** Para pagar comisiones de Divoox; no se retira. */
    prepago,
    /** Comisión apartada de operaciones en curso. */
    reservado,
    /** Ganancias que ya se pueden retirar. */
    gananciasDisponibles: retirable,
    /** Ganancias de operaciones cuyo cobro todavía no se confirmó. */
    gananciasPendientes: Math.max(0, Number(ganado?.s ?? 0) - retirable),
  };
}

export { sentenciaLibro };

/*
 * Divoox Moto · M7 (C-VIAJE-COMISION): la comisión de un VIAJE se aparta del prepago al aceptar,
 * se cobra al terminar y se devuelve si el viaje no se hace (cancelado, soltado, sin señal, no se
 * presentó). Igual que Food en cobro directo, pero por referencia (un viaje no es un pedido, y
 * `libro.pedido_id` apunta a pedidos). Cada pata lleva su referencia única: repetir no duplica.
 */
const refReserva = (op: string, c: string) => `reserva_viaje:${op}:${c}`;

/** Lo que el conductor tiene apartado para ese viaje (0 si nada, o si ya se cobró o se devolvió). */
export async function reservaDeViaje(db: D1Database, operacionId: string, conductorId: string) {
  const r = refReserva(operacionId, conductorId);
  const f = await db
    .prepare(
      // C-VIAJE-PARADAS: también cuentan los ajustes por cambio de paradas (`…:ajuste:<cambio>:reservado`).
      `SELECT COALESCE(SUM(monto), 0) AS monto, MAX(pais) AS pais, MAX(moneda) AS moneda FROM libro
        WHERE cuenta_id = ?1 AND bolsillo = 'reservado'
          AND (referencia IN (?2, ?3, ?4) OR substr(referencia, 1, length(?5)) = ?5)`,
    )
    .bind(
      conductorId,
      `${r}:reservado`,
      `${r}:devuelta:reservado`,
      `${r}:cobrada:reservado`,
      `${r}:ajuste:`,
    )
    .first<{ monto: number; pais: string | null; moneda: string | null }>();
  return { monto: Number(f?.monto ?? 0), pais: f?.pais ?? 'US', moneda: f?.moneda ?? 'USD' };
}

/**
 * Aparta la comisión prevista del viaje si una política de prepago rige en ese mercado. Devuelve
 * `false` solo si rige y no alcanza (el conductor no puede aceptar). Sin política, `true`.
 * C-CREDITO-CONDUCTOR: primero el saldo, después sus ganancias (solas) y después el crédito de su
 * ciudad (el saldo puede quedar bajo cero hasta ese límite). `credito` > 0 en un «no» = llegó al límite.
 */
export async function reservarComisionViaje(
  db: D1Database,
  p: ContextoConductor & { operacionId: string; conductorId: string; valor: number },
): Promise<{ ok: boolean; monto: number; credito: number }> {
  // C-PROMO-CONDUCTOR-FUNDADOR: en sus días sin cobro (Bronce) no se aparta nada: acepta sin recargar.
  if (await sinCobroVigente(db, p.conductorId)) return { ok: true, monto: 0, credito: 0 };
  const entera = await comisionConductor(db, p);
  // C-ESPERA-PUNTOS: lo que pagaron los puntos del pasajero sale de la parte de Divoox. El conductor
  // cobra en mano el total ya rebajado y entrega la comisión rebajada igual: su precio queda entero.
  const c = entera
    ? { ...entera, monto: Math.max(0, entera.monto - (await puntosDeOperacion(db, p.operacionId))) }
    : null;
  if (!c || c.monto <= 0) return { ok: true, monto: 0, credito: 0 };
  const r = refReserva(p.operacionId, p.conductorId);
  if ((await reservaDeViaje(db, p.operacionId, p.conductorId)).monto > 0)
    return { ok: true, monto: c.monto, credito: 0 };
  const credito = await prepararComision(db, {
    conductorId: p.conductorId,
    pais: p.pais,
    moneda: p.moneda,
    monto: c.monto,
  });
  await db.batch([
    sentenciaDescontar(db, {
      cuentaId: p.conductorId,
      bolsillo: 'prepago',
      pais: p.pais,
      moneda: p.moneda,
      monto: c.monto,
      concepto: `reserva_viaje:${p.servicio}`,
      referencia: `${r}:prepago`,
      credito,
    }),
    db
      .prepare(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'reservado', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      )
      .bind(
        crypto.randomUUID(),
        p.conductorId,
        p.pais,
        p.moneda,
        c.monto,
        `reserva_viaje:${p.servicio}`,
        `${r}:reservado`,
        `${r}:prepago`,
      ),
  ]);
  const ok = Boolean(
    await db.prepare('SELECT 1 FROM libro WHERE referencia = ?').bind(`${r}:reservado`).first(),
  );
  return { ok, monto: c.monto, credito };
}

/**
 * C-VIAJE-PARADAS (14 nov 2026): el precio del viaje cambió con el viaje ya aceptado (el pasajero
 * agregó o quitó una parada). Lo apartado se pone al día con la comisión del precio nuevo: si sube,
 * la diferencia sale del prepago SOLO si alcanza (nunca negativo; si no alcanza, queda la de antes);
 * si baja, la diferencia vuelve al prepago. Una vez por cambio (referencia con el id del cambio).
 * Devuelve cuánto se movió (positivo = se apartó más).
 */
export async function reajustarReservaViaje(
  db: D1Database,
  p: ContextoConductor & {
    operacionId: string;
    conductorId: string;
    valor: number;
    cambioId: string;
  },
): Promise<number> {
  const actual = await reservaDeViaje(db, p.operacionId, p.conductorId);
  if (actual.monto <= 0) return 0;
  // C-PROMO-CONDUCTOR-FUNDADOR: el precio nuevo tampoco paga comisión sobre la parte invitada.
  const entera = await comisionConductor(db, {
    ...p,
    valor: baseComisionConInvitada(p.valor, await fundadorDeOperacion(db, p.operacionId)),
  });
  if (!entera) return 0;
  // C-ESPERA-PUNTOS: también con el precio nuevo, lo de los puntos sale de la parte de Divoox.
  const c = {
    ...entera,
    monto: Math.max(0, entera.monto - (await puntosDeOperacion(db, p.operacionId))),
  };
  const delta = c.monto - actual.monto;
  if (delta === 0) return 0;
  const r = `${refReserva(p.operacionId, p.conductorId)}:ajuste:${p.cambioId}`;
  const concepto = `ajuste_viaje:${p.servicio}`;
  if (delta > 0) {
    await db.batch([
      sentenciaDescontar(db, {
        cuentaId: p.conductorId,
        bolsillo: 'prepago',
        pais: actual.pais,
        moneda: actual.moneda,
        monto: delta,
        concepto,
        referencia: `${r}:prepago`,
      }),
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'reservado', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
        )
        .bind(
          crypto.randomUUID(),
          p.conductorId,
          actual.pais,
          actual.moneda,
          delta,
          concepto,
          `${r}:reservado`,
          `${r}:prepago`,
        ),
    ]);
    const ok = await db
      .prepare('SELECT 1 FROM libro WHERE referencia = ?')
      .bind(`${r}:reservado`)
      .first();
    return ok ? delta : 0;
  }
  await db.batch([
    sentenciaLibro(db, {
      cuentaId: p.conductorId,
      bolsillo: 'reservado',
      pais: actual.pais,
      moneda: actual.moneda,
      monto: delta,
      concepto,
      referencia: `${r}:reservado`,
    }),
    sentenciaLibro(db, {
      cuentaId: p.conductorId,
      bolsillo: 'prepago',
      pais: actual.pais,
      moneda: actual.moneda,
      monto: -delta,
      concepto,
      referencia: `${r}:prepago`,
    }),
  ]);
  return delta;
}

/** Devuelve al prepago lo apartado (el viaje no se hizo). Idempotente. */
export async function devolverReservaViaje(
  db: D1Database,
  operacionId: string,
  conductorId: string,
  motivo: string,
): Promise<number> {
  const v = await reservaDeViaje(db, operacionId, conductorId);
  if (v.monto <= 0) return 0;
  const r = refReserva(operacionId, conductorId);
  await db.batch([
    sentenciaLibro(db, {
      cuentaId: conductorId,
      bolsillo: 'reservado',
      pais: v.pais,
      moneda: v.moneda,
      monto: -v.monto,
      concepto: `devolucion_viaje:${motivo}`,
      referencia: `${r}:devuelta:reservado`,
    }),
    sentenciaLibro(db, {
      cuentaId: conductorId,
      bolsillo: 'prepago',
      pais: v.pais,
      moneda: v.moneda,
      monto: v.monto,
      concepto: `devolucion_viaje:${motivo}`,
      referencia: `${r}:devuelta:prepago`,
    }),
  ]);
  return v.monto;
}

/** Devuelve lo apartado por CUALQUIER conductor para ese viaje (cancelado, sin conductor…). */
export async function devolverReservasViaje(db: D1Database, operacionId: string, motivo: string) {
  const { results } = await db
    // C-LIKE-CORTO (31 oct 2026): la base de producción no acepta patrones LIKE de más de 50
    // caracteres («pattern too complex»); con el id del viaje el patrón tenía 60 y toda cancelación
    // fallaba. Se compara el comienzo y el final de la referencia, sin LIKE.
    .prepare(
      `SELECT DISTINCT cuenta_id FROM libro WHERE bolsillo = 'reservado'
         AND substr(referencia, 1, length(?1)) = ?1 AND substr(referencia, -10) = ':reservado'`,
    )
    .bind(`reserva_viaje:${operacionId}:`)
    .all<{ cuenta_id: string }>();
  for (const f of results) await devolverReservaViaje(db, operacionId, f.cuenta_id, motivo);
}

/** Lo apartado se vuelve comisión de Divoox: el viaje se hizo. Idempotente. */
export async function cobrarReservaViaje(
  db: D1Database,
  operacionId: string,
  conductorId: string,
): Promise<number> {
  const v = await reservaDeViaje(db, operacionId, conductorId);
  if (v.monto <= 0) return 0;
  const r = refReserva(operacionId, conductorId);
  // C-QUIEN-PAGA-VIAJES: lo apartado es la comisión entera de Divoox. Si el pasajero pagó una tarifa
  // de servicio (la cobró el conductor en mano), esa parte se anota como TARIFA DE SERVICIO DEL
  // CLIENTE, no como comisión sobre la ganancia del conductor: el libro distingue las dos.
  const q = await db
    .prepare(
      `SELECT COALESCE(CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) AS t
         FROM viajes w JOIN cotizaciones_viaje q ON q.id = w.cotizacion_id WHERE w.operacion_id = ?`,
    )
    .bind(operacionId)
    .first<{ t: number }>();
  const tarifa = Math.min(v.monto, Math.max(0, Number(q?.t ?? 0)));
  const comision = v.monto - tarifa;
  await db.batch([
    sentenciaLibro(db, {
      cuentaId: conductorId,
      bolsillo: 'reservado',
      pais: v.pais,
      moneda: v.moneda,
      monto: -v.monto,
      concepto: comision === 0 ? CONCEPTO_TARIFA_SERVICIO : 'comision_viaje',
      referencia: `${r}:cobrada:reservado`,
    }),
    ...(comision > 0
      ? [
          sentenciaLibro(db, {
            cuentaId: CUENTA_TUMBITE,
            bolsillo: 'comisiones',
            pais: v.pais,
            moneda: v.moneda,
            monto: comision,
            concepto: 'comision_viaje',
            referencia: `${r}:cobrada:divoox`,
          }),
        ]
      : []),
    ...(tarifa > 0
      ? [
          sentenciaLibro(db, {
            cuentaId: CUENTA_TUMBITE,
            bolsillo: 'comisiones',
            pais: v.pais,
            moneda: v.moneda,
            monto: tarifa,
            concepto: CONCEPTO_TARIFA_SERVICIO,
            referencia: `${r}:cobrada:tarifa`,
          }),
        ]
      : []),
  ]);
  // C-RACHA-DIVOOX: lo ganado con la racha paga hasta el 50 % de esta comisión (vuelve a su saldo
  // prepago, lo pone Divoox). Si falla, el viaje queda cobrado igual y lo de la racha sigue guardado.
  await aplicarRachaAViaje(db, {
    operacionId,
    conductorId,
    comisionCentavos: v.monto,
    pais: v.pais,
    moneda: v.moneda,
  }).catch((e: unknown) => console.error('racha: canje del viaje', operacionId, e));
  return v.monto;
}

/** C-QUIEN-PAGA-VIAJES: la tarifa de servicio que pagó el pasajero, en el libro. */
export const CONCEPTO_TARIFA_SERVICIO = 'tarifa_servicio_viaje';
