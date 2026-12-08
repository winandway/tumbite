import { z } from 'zod';
import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { CUENTA_TUMBITE } from './internacional/libro';
import { notificar } from './notificaciones';
import { ErrorDatos } from './validar';
import { cobrarDeudasConSaldo } from './saldoCliente';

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
 */
export async function strikesDe(db: D1Database, clienteId: string, borrarTrasViajes: number) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n, MAX(d.creado_en) AS ultimo FROM deudas_pasajero d
        WHERE d.cliente_id = ?1 AND d.creado_en > COALESCE((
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
    db
      .prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'prepago', ?, ?, ?, 'regalo_cancelacion', ?
          WHERE NOT EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      )
      .bind(crypto.randomUUID(), d.conductor_id, pais, d.moneda, d.monto, ref, ref),
    db
      .prepare(
        `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'comisiones', ?, ?, ?, 'credito_cancelacion', ?
          WHERE NOT EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      )
      .bind(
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
