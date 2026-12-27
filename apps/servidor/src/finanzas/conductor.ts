import { type ServicioFinanciero, calcularComision } from '@tumbite/compartido';
import {
  CUENTA_TUMBITE,
  saldoLibro,
  sentenciaDescontar,
  sentenciaLibro,
  escribirEnLibro,
} from '../internacional/libro';
import { prepararComision } from '../creditoConductor';
import { saldoRetirable } from '../retiros';
import { ErrorDatos } from '../validar';
import { politicaVigente } from './politicas';
import { baseComisionConInvitada, fundadorDeOperacion, sinCobroVigente } from '../fundador';
import { puntosDeOperacion } from '../esperaPuntos';
import { conComisionFlota } from '../flotaComision';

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
  // C-FLOTA-REGIMEN: en una flota, el 15 % (y nada en la gracia antes de la fecha de inicio).
  const c = await conComisionFlota(db, p.conductorId, p.valor, await comisionConductor(db, p));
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
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'comisiones', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
    ).bind(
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
 *
 * C-RESERVA-POR-VUELTA (16 dic 2026) — todos los países: un viaje puede volver a llegarle al mismo
 * conductor. Apartar y devolver son únicos POR VUELTA: la primera usa la referencia de siempre y,
 * cada vez que lo apartado volvió a su saldo, empieza una vuelta nueva con su número
 * (`…:vuelta2:reservado`, `…:vuelta2:devuelta:reservado`). El cobro y los ajustes no llevan número:
 * un viaje se cobra una sola vez.
 *
 * C-CAMIONES-RESERVA-COMISION (26 dic 2026, orden de Richard) — Venezuela: un flete de Camiones aparta,
 * cobra y devuelve con estas mismas funciones. Su operación empieza por `PREFIJO_FLETE` y su referencia
 * por «reserva_camion:», porque un flete no tiene fila en `operaciones`: quien busca reservas de viajes
 * (la salud, la reparación) no lo toma por un viaje perdido. La de los viajes no cambia.
 */
export const PREFIJO_FLETE = 'camion-';
const refReserva = (op: string, c: string) =>
  op.startsWith(PREFIJO_FLETE)
    ? `reserva_camion:${op.slice(PREFIJO_FLETE.length)}:${c}`
    : `reserva_viaje:${op}:${c}`;
const refVuelta = (op: string, c: string, vuelta: number) =>
  vuelta > 1 ? `${refReserva(op, c)}:vuelta${vuelta}` : refReserva(op, c);

/**
 * Lo que el conductor tiene apartado para ese viaje (0 si nada, o si ya se cobró o se devolvió), en
 * qué vuelta va (una más que sus devoluciones) y si en esta vuelta ya apartó. Todo por el índice
 * único de la referencia: solo lee las filas de ese viaje y ese conductor.
 */
export async function reservaDeViaje(db: D1Database, operacionId: string, conductorId: string) {
  const r = refReserva(operacionId, conductorId);
  const f = await db
    .prepare(
      // C-VIAJE-PARADAS: también cuentan los ajustes por cambio de paradas (`…:ajuste:<cambio>:reservado`).
      `SELECT COALESCE(SUM(monto), 0) AS monto, MAX(pais) AS pais, MAX(moneda) AS moneda,
              COUNT(CASE WHEN substr(referencia, -19) = ':devuelta:reservado' THEN 1 END) AS devueltas,
              COUNT(CASE WHEN referencia = ?1 || 'reservado'
                           OR (substr(referencia, length(?1) + 1, 6) = 'vuelta'
                               AND substr(referencia, -19) <> ':devuelta:reservado') THEN 1 END) AS apartadas
         FROM libro
        WHERE referencia >= ?1 AND referencia < ?2 AND bolsillo = 'reservado'`,
    )
    .bind(`${r}:`, `${r};`)
    .first<{
      monto: number;
      pais: string | null;
      moneda: string | null;
      devueltas: number;
      apartadas: number;
    }>();
  const devueltas = Number(f?.devueltas ?? 0);
  return {
    monto: Number(f?.monto ?? 0),
    pais: f?.pais ?? 'US',
    moneda: f?.moneda ?? 'USD',
    vuelta: devueltas + 1,
    apartada: Number(f?.apartadas ?? 0) > devueltas,
  };
}

/** Cuántas veces se intenta apartar si otra petición del mismo conductor cierra la vuelta en medio. */
const INTENTOS_DE_APARTAR = 3;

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
  // C-FLOTA-REGIMEN: en una flota, el 15 % (y nada en la gracia antes de la fecha de inicio).
  const entera = await conComisionFlota(db, p.conductorId, p.valor, await comisionConductor(db, p));
  // C-ESPERA-PUNTOS: lo que pagaron los puntos del pasajero sale de la parte de Divoox. El conductor
  // cobra en mano el total ya rebajado y entrega la comisión rebajada igual: su precio queda entero.
  const c = entera
    ? { ...entera, monto: Math.max(0, entera.monto - (await puntosDeOperacion(db, p.operacionId))) }
    : null;
  if (!c || c.monto <= 0) return { ok: true, monto: 0, credito: 0 };
  let credito = 0;
  let intentada = 0;
  for (let i = 0; ; i++) {
    const v = await reservaDeViaje(db, p.operacionId, p.conductorId);
    if (v.apartada) return { ok: true, monto: c.monto, credito };
    // En esta misma vuelta ya se intentó y no entró: no alcanza.
    if (v.vuelta === intentada || i === INTENTOS_DE_APARTAR)
      return { ok: false, monto: c.monto, credito };
    intentada = v.vuelta;
    const r = refVuelta(p.operacionId, p.conductorId, v.vuelta);
    credito = await prepararComision(db, {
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
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'reservado', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      ).bind(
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
  }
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
  const valor = baseComisionConInvitada(p.valor, await fundadorDeOperacion(db, p.operacionId));
  // C-FLOTA-REGIMEN: con el precio nuevo, la flota sigue en su 15 %.
  const entera = await conComisionFlota(
    db,
    p.conductorId,
    valor,
    await comisionConductor(db, { ...p, valor }),
  );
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
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'reservado', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      ).bind(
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

/**
 * Devuelve al prepago lo apartado (el viaje no se hizo, o ya no es suyo). Idempotente por vuelta.
 * C-RESERVA-POR-VUELTA: la condición va en la MISMA sentencia que escribe: si el viaje es suyo (en
 * curso o terminado), no entra nada, llegue cuando llegue la petición. Devuelve lo que volvió.
 */
export async function devolverReservaViaje(
  db: D1Database,
  operacionId: string,
  conductorId: string,
  motivo: string,
): Promise<number> {
  const v = await reservaDeViaje(db, operacionId, conductorId);
  if (v.monto <= 0) return 0;
  const r = refVuelta(operacionId, conductorId, v.vuelta);
  // C-CAMIONES-RESERVA-COMISION: lo mismo con un flete contratado (salvo que el equipo quitara su
  // comisión). Un viaje no lleva esta condición: su sentencia queda como estaba.
  const fleteSuyo = operacionId.startsWith(PREFIJO_FLETE)
    ? `AND NOT EXISTS (SELECT 1 FROM camiones_acuerdos f
                        WHERE f.id = substr(?9, ${PREFIJO_FLETE.length + 1}) AND f.conductor_id = ?2
                          AND f.estado = 'aceptado' AND f.comision_anulada_en IS NULL)`
    : '';
  const pata = (bolsillo: 'reservado' | 'prepago', monto: number) =>
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
          WHERE NOT EXISTS (SELECT 1 FROM operaciones o JOIN viajes w ON w.operacion_id = o.id
                             WHERE o.id = ?9 AND o.conductor_id = ?2
                               AND o.estado_general NOT IN ('cancelada', 'sin_conductor')
                               AND w.estado <> 'no_show') ${fleteSuyo}`,
    ).bind(
      crypto.randomUUID(),
      conductorId,
      bolsillo,
      v.pais,
      v.moneda,
      monto,
      `devolucion_viaje:${motivo}`,
      `${r}:devuelta:${bolsillo}`,
      operacionId,
    );
  const [salida] = await db.batch([pata('reservado', -v.monto), pata('prepago', v.monto)]);
  return salida?.meta.changes ? v.monto : 0;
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

/**
 * C-RESERVA-VIAJE-DEVUELTA (16 dic 2026, aprobado por Gerencia; dinero de conductores) — todos los
 * países. Cancelar, soltar, pedir otro conductor o cerrar por soporte cambian PRIMERO el estado del
 * viaje y DESPUÉS devuelven lo apartado. Si la petición se corta en medio (la base saturada del 15
 * dic), el viaje queda cerrado y la comisión apartada se queda ahí: el 15 dic, 0,69 USD de un
 * conductor de El Vigía. El estado va primero a propósito: devolver antes y que el cambio de estado
 * falle (el viaje siguió) dejaría al conductor sin comisión apartada en un viaje que sí hace.
 *
 * Esta reparación devuelve, con la misma devolución idempotente de siempre, lo que un conductor
 * tiene apartado de un viaje que ya no es suyo (cerrado sin hacerse, o tomado por otro, o de vuelta a
 * buscar) y lleva más de 10 minutos así. Un viaje terminado por ese mismo conductor nunca se toca:
 * ahí la reserva se cobra.
 *
 * SOLO las reservas creadas desde que el arreglo corre en producción (`corteReservasColgadas`): lo anterior (los 0,69 USD del 15
 * dic) espera la decisión de Richard y se devuelve a mano con la ruta de admin, nunca sola.
 */
export const CORTE_RESERVAS_REPARABLES = '2026-12-16 00:00:00'; // piso: nunca antes
/** Minutos que una reserva puede quedar colgada antes de repararla (los mismos del canario). */
export const MINUTOS_RESERVA_COLGADA = 10;

/**
 * Lo que un conductor tiene apartado de un viaje que ya no es suyo: cancelado, sin conductor, el
 * pasajero no se presentó, o el viaje lo tiene otro (o nadie). Por el índice único de la referencia
 * (como el canario), nunca el libro entero.
 * - `operacionId`: solo ese viaje (el reintento de una ruta termina lo que el primer intento dejó).
 * - `antesDe`: solo reservas creadas hasta ese momento (la de un conductor que acepta después no se toca).
 * - `desde` + `minutos`: la reparación del reloj (reservas desde el corte y de más de 10 minutos).
 */
export async function reservasSinViaje(
  db: D1Database,
  o: {
    operacionId?: string;
    antesDe?: string | null;
    desde?: string | null;
    minutos?: number;
    limite?: number;
  } = {},
): Promise<{ operacionId: string; conductorId: string; monto: number }[]> {
  const desdeRef = o.operacionId ? `reserva_viaje:${o.operacionId}:` : 'reserva_viaje:';
  const hastaRef = o.operacionId ? `reserva_viaje:${o.operacionId};` : 'reserva_viaje;';
  const { results } = await db
    .prepare(
      `SELECT r.op AS operacionId, r.cuenta_id AS conductorId, SUM(r.monto) AS monto FROM (
         SELECT substr(l.referencia, 15, instr(substr(l.referencia, 15), ':') - 1) AS op,
                l.cuenta_id, l.monto, l.creado_en
           FROM libro l
          WHERE l.referencia >= ?1 AND l.referencia < ?2 AND l.bolsillo = 'reservado') r
       JOIN operaciones o ON o.id = r.op
       JOIN viajes v ON v.operacion_id = r.op
      WHERE (o.estado_general IN ('cancelada', 'sin_conductor') OR v.estado = 'no_show'
             OR o.conductor_id IS NULL OR o.conductor_id <> r.cuenta_id)
        AND (?3 IS NULL OR o.actualizado_en < datetime('now', ?3))
      GROUP BY r.op, r.cuenta_id
     HAVING SUM(r.monto) > 0
        -- C-RESERVA-POR-VUELTA: lo que sigue apartado es de su última vuelta; su hora es la que manda.
        AND (?3 IS NULL OR MAX(CASE WHEN r.monto > 0 THEN r.creado_en END) < datetime('now', ?3))
        AND (?4 IS NULL OR MIN(r.creado_en) >= ?4)
        AND (?5 IS NULL OR MAX(CASE WHEN r.monto > 0 THEN r.creado_en END) <= ?5)
      LIMIT ?6`,
    )
    .bind(
      desdeRef,
      hastaRef,
      o.minutos == null ? null : `-${o.minutos} minutes`,
      o.desde ?? null,
      o.antesDe ?? null,
      o.limite ?? 50,
    )
    .all<{ operacionId: string; conductorId: string; monto: number }>();
  return results.map((f) => ({ ...f, monto: Number(f.monto) }));
}

/** Cuándo pasó el cambio de estado de esa clave (el reintento solo toca reservas de antes). */
export async function horaDelEvento(db: D1Database, clave: string): Promise<string | null> {
  const f = await db
    .prepare('SELECT creado_en FROM eventos_operacion WHERE idempotencia = ?')
    .bind(clave)
    .first<{ creado_en: string }>();
  return f?.creado_en ?? null;
}

/** Devuelve lo apartado de ese viaje por quien ya no lo tiene. Idempotente. Cuántas devolvió. */
export async function devolverReservasSinViaje(
  db: D1Database,
  operacionId: string,
  motivo: string,
  antesDe: string | null = null,
): Promise<number> {
  let n = 0;
  for (const r of await reservasSinViaje(db, { operacionId, antesDe }))
    if ((await devolverReservaViaje(db, operacionId, r.conductorId, motivo)) > 0) n++;
  return n;
}

/** Clave de `config` con el momento de la primera vuelta de la reparación (= el arreglo ya publicado). */
export const CLAVE_CORTE_RESERVAS = 'corte_reservas_colgadas';

/**
 * Desde cuándo repara: la primera vuelta del reloj con este arreglo publicado deja su hora en
 * `config` (una sola vez) y nunca antes de `CORTE_RESERVAS_REPARABLES`. Así lo de antes de publicar
 * (los 0,69 USD del 15 dic) jamás se devuelve solo.
 */
export async function corteReservasColgadas(db: D1Database): Promise<string> {
  await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, datetime('now'))")
    .bind(CLAVE_CORTE_RESERVAS)
    .run();
  return leerCorteReservas(db);
}

/** El corte, solo leyendo (nada escribe por mirar). Sin marca todavía: ahora (nada se reparó aún). */
export async function leerCorteReservas(db: D1Database): Promise<string> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CORTE_RESERVAS)
    .first<{ valor: string }>();
  const marcado = f?.valor ?? new Date().toISOString().slice(0, 19).replace('T', ' ');
  return marcado > CORTE_RESERVAS_REPARABLES ? marcado : CORTE_RESERVAS_REPARABLES;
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
  return v.monto;
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026): el equipo rechazó el cobro del viaje, así que Divoox no se
 * queda con la comisión: vuelve al saldo del conductor, siga apartada o ya cobrada (el pasajero avisó
 * después de terminar). Solo la llama quien está rechazando ese cobro. Idempotente.
 */
export async function devolverComisionRechazada(
  db: D1Database,
  operacionId: string,
  conductorId: string,
): Promise<number> {
  const r = refReserva(operacionId, conductorId);
  const apartada = await reservaDeViaje(db, operacionId, conductorId);
  const { results: cobradas } = await db
    .prepare(
      "SELECT monto, pais, moneda, concepto FROM libro WHERE referencia IN (?1 || ':cobrada:divoox', ?1 || ':cobrada:tarifa')",
    )
    .bind(r)
    .all<{ monto: number; pais: string; moneda: string; concepto: string }>();
  const cobrada = cobradas.reduce((s, f) => s + Number(f.monto), 0);
  const monto = apartada.monto > 0 ? apartada.monto : cobrada;
  if (monto <= 0) return 0;
  const pata = (
    cuentaId: string,
    bolsillo: 'reservado' | 'comisiones' | 'prepago',
    n: number,
    concepto = CONCEPTO_COMISION_RECHAZADA,
    sufijo: string = bolsillo,
  ) =>
    sentenciaLibro(db, {
      cuentaId,
      bolsillo,
      pais: cobradas[0]?.pais ?? apartada.pais,
      moneda: cobradas[0]?.moneda ?? apartada.moneda,
      monto: n,
      concepto,
      referencia: `${r}:rechazada:${sufijo}`,
    });
  await db.batch([
    ...(apartada.monto > 0
      ? [pata(conductorId, 'reservado', -monto)]
      : // La comisión y la tarifa de servicio se deshacen cada una con su nombre, como se cobraron.
        cobradas.map((f) =>
          f.concepto === CONCEPTO_TARIFA_SERVICIO
            ? pata(
                CUENTA_TUMBITE,
                'comisiones',
                -Number(f.monto),
                'devolucion_viaje:tarifa_rechazada',
                'tarifa',
              )
            : pata(CUENTA_TUMBITE, 'comisiones', -Number(f.monto)),
        )),
    pata(conductorId, 'prepago', monto),
  ]);
  return monto;
}

/** La comisión de un viaje cuyo cobro rechazó el equipo: resta de lo que ganó Divoox. */
export const CONCEPTO_COMISION_RECHAZADA = 'devolucion_viaje:cobro_rechazado';

/** C-QUIEN-PAGA-VIAJES: la tarifa de servicio que pagó el pasajero, en el libro. */
export const CONCEPTO_TARIFA_SERVICIO = 'tarifa_servicio_viaje';
