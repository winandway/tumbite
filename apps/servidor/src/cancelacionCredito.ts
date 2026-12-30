import { z } from 'zod';
import { MONEDA_SALDO_DIVOOX, formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { CUENTA_TUMBITE, escribirEnLibro } from './internacional/libro';
import { notificar } from './notificaciones';
import { ErrorDatos } from './validar';
import { cobrarDeudasConSaldo, cargarSaldoCliente } from './saldoCliente';
import { nuevoId } from './cripto';

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026): «Al conductor afectado se le paga AL INSTANTE,
 * pero en su billetera de saldo para trabajar… Así Divoox no saca dinero de caja». Todos los países.
 *
 * - El conductor recibe el cargo en su SALDO PARA TRABAJAR (el bolsillo `prepago` del libro, el mismo
 *   del regalo de arranque: paga comisiones dentro de Divoox, no es efectivo y no se retira), en el
 *   mismo momento de la cancelación, tenga o no saldo el cliente. Lo pone la cuenta de Divoox.
 * - El cliente queda debiéndolo a Divoox (`deudas_pasajero`) y cada cancelación cobrable es un strike:
 *   no se le bloquea; al tercero se le pide con amabilidad que pague; la suspensión existe, apagada,
 *   y se enciende desde el panel. Los strikes se borran solos tras N viajes completados.
 */

/** Las reglas de las cancelaciones (config `cancelaciones_reglas`), editables en el panel. */
export const esquemaReglasCancelacion = z.object({
  /** Al llegar a este número de strikes se le pide con amabilidad que pague. */
  strikesParaAviso: z.number().int().min(1).max(20),
  /** Los strikes se borran tras este número de viajes completados sin cancelar. */
  borrarTrasViajes: z.number().int().min(1).max(100),
  /** La suspensión por strikes: apagada hasta que el equipo la encienda. */
  suspension: z.object({
    activa: z.boolean(),
    strikes: z.number().int().min(1).max(50),
    dias: z.union([z.literal(7), z.literal(15)]),
  }),
});
export type ReglasCancelacion = z.infer<typeof esquemaReglasCancelacion>;
export const REGLAS_CANCELACION_INICIALES: ReglasCancelacion = {
  strikesParaAviso: 3,
  borrarTrasViajes: 10,
  suspension: { activa: false, strikes: 5, dias: 7 },
};
const CLAVE = 'cancelaciones_reglas';

export async function leerReglasCancelacion(db: D1Database): Promise<ReglasCancelacion> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE)
    .first<{ valor: string }>();
  try {
    return f ? esquemaReglasCancelacion.parse(JSON.parse(f.valor)) : REGLAS_CANCELACION_INICIALES;
  } catch {
    return REGLAS_CANCELACION_INICIALES;
  }
}

export async function guardarReglasCancelacion(
  db: D1Database,
  reglas: ReglasCancelacion,
  actorId: string,
) {
  const antes = await leerReglasCancelacion(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = ?2, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE, JSON.stringify(reglas)),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, 'cancelaciones.reglas', 'config:cancelaciones_reglas', ?, ?)",
      )
      .bind(actorId, JSON.stringify(antes), JSON.stringify(reglas)),
  ]);
  return reglas;
}

/**
 * Los strikes de un cliente: sus cancelaciones y «no se presentó» cobrables desde su último borrón,
 * que llega solo al completar N viajes después del último strike. Se calcula al leer (nada escribe).
 * Un cargo anulado por el equipo («perdonada») ya no cuenta como strike.
 */
export async function strikesDe(db: D1Database, clienteId: string, borrarTrasViajes: number) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n, MAX(d.creado_en) AS ultimo FROM deudas_pasajero d
        WHERE d.cliente_id = ?1 AND d.estado <> 'perdonada' AND d.creado_en > COALESCE((
          SELECT v.terminado_en FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
           WHERE o.cliente_id = ?1 AND v.estado = 'terminado' AND v.terminado_en IS NOT NULL
           ORDER BY v.terminado_en DESC LIMIT 1 OFFSET ?2), '')`,
    )
    .bind(clienteId, Math.max(0, borrarTrasViajes - 1))
    .first<{ n: number; ultimo: string | null }>();
  return { strikes: Number(f?.n ?? 0), ultimo: f?.ultimo ?? null };
}

/**
 * La suspensión por strikes (si el equipo la encendió): con los strikes del tope o más, no pide viajes
 * hasta que pasen los días desde el último. Apagada, nunca frena.
 */
export async function exigirSinSuspension(db: D1Database, clienteId: string) {
  const reglas = await leerReglasCancelacion(db);
  if (!reglas.suspension.activa) return;
  const s = await strikesDe(db, clienteId, reglas.borrarTrasViajes);
  if (s.strikes < reglas.suspension.strikes || !s.ultimo) return;
  const hasta = await db
    .prepare(
      "SELECT datetime(?, '+' || ? || ' days') AS hasta, datetime(?, '+' || ? || ' days') > datetime('now') AS vigente",
    )
    .bind(s.ultimo, reglas.suspension.dias, s.ultimo, reglas.suspension.dias)
    .first<{ hasta: string; vigente: number }>();
  if (!hasta || Number(hasta.vigente) !== 1) return;
  throw new ErrorDatos(
    `Tu cuenta no puede pedir viajes hasta el ${hasta.hasta.slice(0, 10)} por cancelar viajes cuando tu conductor ya iba en camino.`,
    'suspension',
    409,
  );
}

/**
 * Acredita al conductor afectado el cargo de una deuda, en su saldo para trabajar, UNA vez por deuda
 * (la referencia del libro lo asegura). La contrapartida es de la cuenta de Divoox. Le avisa.
 */
export async function acreditarCancelacion(
  env: Env | undefined,
  db: D1Database,
  deudaId: string,
  /** false: el aviso de la cancelación ya lleva el monto (C-CANCELACION-TIEMPO-Y-DISTANCIA). */
  avisar = true,
) {
  const d = await db
    .prepare(
      `SELECT d.id, d.conductor_id, d.monto, d.moneda, d.motivo,
              (SELECT z.pais FROM operaciones o JOIN zonas z ON z.id = o.zona_id WHERE o.id = d.operacion_id) AS pais
         FROM deudas_pasajero d WHERE d.id = ?`,
    )
    .bind(deudaId)
    .first<{
      id: string;
      conductor_id: string | null;
      monto: number;
      moneda: string;
      motivo: string;
      pais: string | null;
    }>();
  if (!d?.conductor_id || !(d.monto > 0)) return false;
  const ref = `cancelacion-credito:${d.id}`;
  const pais = d.pais ?? 'VE';
  const [ins] = await db.batch([
    escribirEnLibro(
      db,
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'prepago', ?, ?, ?, 'regalo_cancelacion', ?
          WHERE NOT EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
    ).bind(crypto.randomUUID(), d.conductor_id, pais, d.moneda, d.monto, ref, ref),
    escribirEnLibro(
      db,
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'comisiones', ?, ?, ?, 'credito_cancelacion', ?
          WHERE NOT EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
    ).bind(
      crypto.randomUUID(),
      CUENTA_TUMBITE,
      pais,
      d.moneda,
      -d.monto,
      `${ref}:divoox`,
      `${ref}:divoox`,
    ),
  ]);
  if (!ins?.meta.changes) return false;
  if (env && avisar)
    await notificar(env, db, { id: d.conductor_id, app: 'repartidor' }, (i) => ({
      titulo:
        i === 'en'
          ? `We credited you ${formatearMonto(d.monto, d.moneda, 'en')}`
          : `Te acreditamos ${formatearMonto(d.monto, d.moneda, 'es')}`,
      cuerpo:
        i === 'en'
          ? `For your rider’s ${d.motivo === 'no_se_presento' ? 'no-show' : 'cancellation'}. It’s in your balance to work with.`
          : `Por ${d.motivo === 'no_se_presento' ? 'el «no se presentó»' : 'la cancelación'} de tu pasajero. Ya está en tu saldo para trabajar.`,
      datos: { tipo: 'saldo_recargado' },
      canal: 'dinero',
    })).catch((e: unknown) =>
      console.error('cancelación: no salió el aviso al conductor', String(e)),
    );
  return true;
}

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026): después de un cargo de cancelación o de «no se
 * presentó». El conductor lo recibe YA en su saldo para trabajar; el cliente lo paga con su Saldo Divoox
 * si tiene (si no, al recargar o sumado a su próximo viaje); y suma un strike: al llegar al número de
 * las reglas se le pide con amabilidad que pague. Nunca se le bloquea por esto (la suspensión, si el
 * equipo la enciende, va aparte).
 */
export async function despuesDelCargo(
  env: Env | undefined,
  db: D1Database,
  clienteId: string,
  deudaId: string,
  avisarConductor = true,
) {
  await acreditarCancelacion(env, db, deudaId, avisarConductor);
  const pagadaConSaldo = (await cobrarDeudasConSaldo(db, clienteId)) > 0;
  const reglas = await leerReglasCancelacion(db);
  const { strikes } = await strikesDe(db, clienteId, reglas.borrarTrasViajes);
  return { pagadaConSaldo, strikes, avisoStrikes: strikes >= reglas.strikesParaAviso };
}

export type ResultadoAnularDeuda = {
  deudaId: string;
  /** La deuda ya estaba anulada: no se hizo nada de nuevo. */
  repetida: boolean;
  /** Lo que se le devolvió a las ganancias del conductor que la cobró en mano (centavos). */
  devueltoAlConductor: number;
  /** Lo que se le acreditó al pasajero en su Saldo Divoox (centavos). */
  devueltoAlPasajero: number;
};

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026, orden de Richard): anular una penalización (cancelación o «no se
 * presentó») que no le correspondía al pasajero. UNA vez por deuda, con el motivo escrito y en la
 * auditoría del equipo:
 * - La deuda queda «perdonada» (el pasajero ya no la debe; no se suma a su próximo viaje).
 * - Si ya se había cobrado en otro viaje, el descuento que le hicieron al conductor que la cobró en
 *   mano se le devuelve a sus ganancias (y Divoox deshace lo que había recuperado).
 * - Si `devolverAlPasajero`, el monto cobrado vuelve al pasajero como Saldo Divoox.
 * Lo que Divoox le acreditó al conductor afectado cuando se canceló (su saldo para trabajar) NO se
 * toca: el conductor hizo el camino. Nunca escribe a mano: es la ruta de administración del equipo.
 */
export async function anularDeudaPasajero(
  env: Env | undefined,
  db: D1Database,
  p: { deudaId: string; motivo: string; devolverAlPasajero: boolean; autorId: string },
): Promise<ResultadoAnularDeuda> {
  const motivo = p.motivo.trim();
  if (motivo.length < 10)
    throw new ErrorDatos('Escribe el motivo de la anulación (10 letras o más).', 'motivo', 422);
  const d = await db
    .prepare(
      `SELECT d.id, d.cliente_id, d.operacion_id, d.motivo, d.monto, d.moneda, d.estado, d.cobrada_en,
              (SELECT z.pais FROM operaciones o JOIN zonas z ON z.id = o.zona_id WHERE o.id = d.operacion_id) AS pais,
              ${SQL_COBRO_VIGENTE('d')} AS cobro
         FROM deudas_pasajero d WHERE d.id = ?`,
    )
    .bind(p.deudaId)
    .first<{
      id: string;
      cliente_id: string;
      operacion_id: string;
      motivo: string;
      monto: number;
      moneda: string;
      estado: string;
      cobrada_en: string | null;
      pais: string | null;
      cobro: string | null;
    }>();
  if (!d) throw new ErrorDatos('No encontramos esa deuda.', undefined, 404);
  if (d.estado === 'perdonada')
    return { deudaId: d.id, repetida: true, devueltoAlConductor: 0, devueltoAlPasajero: 0 };
  const cobradaEnViaje = d.estado === 'cobrada' && d.cobrada_en && d.cobrada_en !== 'saldo';
  const devolverPasajero = p.devolverAlPasajero && d.estado === 'cobrada';
  if (devolverPasajero && d.moneda !== MONEDA_SALDO_DIVOOX)
    throw new ErrorDatos(
      `El Saldo Divoox es en ${MONEDA_SALDO_DIVOOX}: esta deuda es en ${d.moneda}. Anúlala sin devolver y resuelve el dinero aparte.`,
      'moneda',
      422,
    );
  // El descuento que sigue en pie. Si un rechazo ya lo deshizo (C-INICIO-IMPOSIBLE-DE-OLVIDAR), no hay nada.
  const ref = d.cobro ?? '';
  const pais = d.pais ?? 'VE';
  // La deuda se perdona PRIMERO: el saldo que se acredita después no la vuelve a pagar solo.
  const [perdonada, devolucion] = await db.batch([
    db
      .prepare(
        `UPDATE deudas_pasajero SET estado = 'perdonada', resuelta_en = datetime('now')
          WHERE id = ? AND estado IN ('pendiente', 'cobrada')`,
      )
      .bind(d.id),
    // El descuento al conductor que la cobró en mano vuelve a sus ganancias, una vez.
    db
      .prepare(
        `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
         SELECT ?1, m.usuario_id, -m.monto, 'ajuste', ?3
           FROM movimientos m
          WHERE m.referencia = ?2 AND NOT EXISTS (SELECT 1 FROM movimientos x WHERE x.referencia = ?3)`,
      )
      .bind(nuevoId(), ref, `deuda-viaje:${d.id}:anulada`),
    // Divoox deshace lo que había recuperado de ese conductor.
    escribirEnLibro(
      db,
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?1, ?2, 'comisiones', ?3, ?4, -l.monto, 'cancelacion_recuperada_anulada', ?6, ?7
           FROM libro l
          WHERE l.referencia = ?5 AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = ?6)`,
    ).bind(
      crypto.randomUUID(),
      CUENTA_TUMBITE,
      pais,
      d.moneda,
      `${ref}:recuperada`,
      `${ref}:recuperada:anulada`,
      p.autorId,
    ),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'deuda_pasajero_anulada', ?, ?, ?)`,
      )
      .bind(
        p.autorId,
        `deuda:${d.id}`,
        JSON.stringify({
          estado: d.estado,
          motivo: d.motivo,
          monto: d.monto,
          moneda: d.moneda,
          cobradaEn: d.cobrada_en,
          cliente: d.cliente_id,
          operacion: d.operacion_id,
        }),
        JSON.stringify({ estado: 'perdonada', motivo, devolverAlPasajero: devolverPasajero }),
      ),
  ]);
  if (!perdonada?.meta.changes)
    return { deudaId: d.id, repetida: true, devueltoAlConductor: 0, devueltoAlPasajero: 0 };
  const alConductor = cobradaEnViaje && d.cobro && devolucion?.meta.changes ? d.monto : 0;
  let alPasajero = 0;
  if (devolverPasajero) {
    await cargarSaldoCliente(env, db, {
      clienteId: d.cliente_id,
      monto: d.monto,
      motivo: 'recarga_regalo',
      nota: `Devolución de un cargo que no correspondía · ${motivo}`.slice(0, 110),
      comprobante: '',
      autorId: p.autorId,
      idempotencia: `anular-deuda:${d.id}`,
      esDevolucion: true,
    });
    alPasajero = d.monto;
  }
  return {
    deudaId: d.id,
    repetida: false,
    devueltoAlConductor: alConductor,
    devueltoAlPasajero: alPasajero,
  };
}

export type ResultadoAnularEnLote = {
  alcance: 'pendientes' | 'cobradas';
  anuladas: number;
  /** Lo devuelto a los pasajeros como Saldo Divoox (centavos), solo en «cobradas». */
  devueltoAlPasajero: number;
  /** Lo devuelto a las ganancias de los conductores que cobraron en mano (centavos). */
  devueltoAlConductor: number;
  /** Las que no se pudieron anular, con su razón (nunca se callan). */
  fallidas: { id: string; error: string }[];
};

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026, orden de Richard: «ser más amigables con los usuarios»): quitar
 * de una vez las sanciones que ya existen. `pendientes`: nadie les debe nada a Divoox (no hay dinero que
 * devolver). `cobradas`: cada una se anula y el monto vuelve al pasajero como Saldo Divoox (y el
 * descuento a su conductor, si lo cobró en mano). Cada deuda pasa por `anularDeudaPasajero`: una vez,
 * con motivo y en la auditoría. Tope de 500 por vez.
 */
export async function anularCargosEnLote(
  env: Env | undefined,
  db: D1Database,
  p: { alcance: 'pendientes' | 'cobradas'; motivo: string; autorId: string },
): Promise<ResultadoAnularEnLote> {
  const estado = p.alcance === 'pendientes' ? 'pendiente' : 'cobrada';
  const { results } = await db
    .prepare(`SELECT id FROM deudas_pasajero WHERE estado = ? ORDER BY creado_en LIMIT 500`)
    .bind(estado)
    .all<{ id: string }>();
  const r: ResultadoAnularEnLote = {
    alcance: p.alcance,
    anuladas: 0,
    devueltoAlPasajero: 0,
    devueltoAlConductor: 0,
    fallidas: [],
  };
  for (const { id } of results) {
    try {
      const x = await anularDeudaPasajero(env, db, {
        deudaId: id,
        motivo: p.motivo,
        devolverAlPasajero: p.alcance === 'cobradas',
        autorId: p.autorId,
      });
      if (!x.repetida) r.anuladas += 1;
      r.devueltoAlPasajero += x.devueltoAlPasajero;
      r.devueltoAlConductor += x.devueltoAlConductor;
    } catch (e) {
      r.fallidas.push({ id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return r;
}

/**
 * Referencias del cobro de una deuda dentro de un viaje: el descuento al conductor que la cobró
 * (`…:cobrador`) y su asiento de Divoox (`…:cobrador:recuperada`). Es una sola por deuda, `deuda-viaje:<deuda>:cobrador`,
 * salvo que el equipo haya rechazado el cobro de aquel viaje: entonces la deuda se vuelve a cobrar en otro y
 * esa segunda vez lleva el viaje, `deuda-viaje:<deuda>:<viaje>:cobrador`.
 */
const SQL_DESHECHA = (d: string) =>
  `EXISTS (SELECT 1 FROM movimientos z WHERE z.referencia >= 'deuda-viaje:' || ${d}.id || ':'
             AND z.referencia < 'deuda-viaje:' || ${d}.id || ';' AND substr(z.referencia, -10) = ':rechazada')`;

/** El descuento de esa deuda que sigue en pie por el viaje en que figura cobrada; NULL si no hay. */
const SQL_COBRO_VIGENTE = (d: string) =>
  `(SELECT m.referencia FROM movimientos m
     WHERE ${d}.estado = 'cobrada'
       AND (m.referencia = 'deuda-viaje:' || ${d}.id || ':' || ${d}.cobrada_en || ':cobrador'
            OR (m.referencia = 'deuda-viaje:' || ${d}.id || ':cobrador' AND NOT ${SQL_DESHECHA(d)}))
     LIMIT 1)`;

/** Con qué referencia se le descuenta esta deuda al conductor que la cobra en este viaje. */
export async function refCobroDeuda(db: D1Database, deudaId: string, operacionId: string) {
  const f = await db
    .prepare(`SELECT ${SQL_DESHECHA('d')} AS deshecha FROM deudas_pasajero d WHERE d.id = ?`)
    .bind(deudaId)
    .first<{ deshecha: number }>();
  return Number(f?.deshecha ?? 0) === 1
    ? `deuda-viaje:${deudaId}:${operacionId}:cobrador`
    : `deuda-viaje:${deudaId}:cobrador`;
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. El equipo rechazó el cobro de un viaje al
 * que se le había sumado una cancelación anterior del pasajero. Rechazar es decir que ese pasajero no iba:
 * no la pagó, ni con tarjeta (se devolvió entera) ni en mano. La deuda vuelve a quedar pendiente, el
 * conductor recupera lo que se le descontó y Divoox deshace su asiento. Todo en un solo paso: repetirlo no
 * encuentra nada que deshacer. Lo que se le pagó al conductor afectado por aquella cancelación no se toca.
 */
export async function devolverDeudasDelViaje(
  db: D1Database,
  p: { operacionId: string; conductorId: string; autorId: string },
) {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.monto, ${SQL_COBRO_VIGENTE('d')} AS cobro FROM deudas_pasajero d
        WHERE d.cobrada_en = ? AND d.estado = 'cobrada'`,
    )
    .bind(p.operacionId)
    .all<{ id: string; monto: number; cobro: string | null }>();
  for (const d of results) {
    const ref = `deuda-viaje:${d.id}:${p.operacionId}:rechazada`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
           SELECT ?1, m.usuario_id, -m.monto, 'ajuste', ?3 FROM movimientos m
            WHERE m.referencia = ?2 AND NOT EXISTS (SELECT 1 FROM movimientos x WHERE x.referencia = ?3)`,
        )
        .bind(nuevoId(), d.cobro ?? '', ref),
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
           SELECT ?1, cuenta_id, bolsillo, pais, moneda, -monto, 'cancelacion_recuperada_anulada', ?3, ?4
             FROM libro WHERE referencia = ?2`,
      ).bind(crypto.randomUUID(), `${d.cobro ?? ''}:recuperada`, `${ref}:recuperada`, p.autorId),
      db
        .prepare(
          `UPDATE viajes SET total_final_centavos = total_final_centavos - ?1
            WHERE operacion_id = ?2 AND total_final_centavos >= ?1
              AND EXISTS (SELECT 1 FROM deudas_pasajero WHERE id = ?3 AND cobrada_en = ?2)`,
        )
        .bind(d.monto, p.operacionId, d.id),
      db
        .prepare(
          `UPDATE deudas_pasajero SET estado = 'pendiente', resuelta_en = NULL, cobrada_en = NULL
            WHERE id = ? AND cobrada_en = ? AND estado = 'cobrada'`,
        )
        .bind(d.id, p.operacionId),
    ]);
  }
}
