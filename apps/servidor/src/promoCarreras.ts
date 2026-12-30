import { MONEDA_SALDO_DIVOOX, formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { huellaTelefono, medirViajeReal } from './regalosDivoox';
import { asegurarLotes } from './saldoLotes';
import { sentenciaMovimientoDeLote } from './saldoRegalos';
import { CUENTA_RECIBE_REGALO_SQL } from './regaloTodas';

/**
 * C-PROMO-CARRERAS (7 dic 2026, Richard: «a partir del día 12 vamos a comenzar con otra promoción…
 * después de 5 carreras les regalamos $5… se acaba el 31 de diciembre. Hay que ponerle un tope»).
 * Venezuela. Vive en `config.promo_carreras`: sin fila no existe (nada corre).
 *
 * - Cuenta cada viaje REAL de moto o carro terminado dentro de las fechas que el pasajero pagó con su
 *   dinero (uno con regalo o Saldo Divoox no cuenta).
 * - Al llegar a las carreras pedidas se entrega UNA vez en la vida: por cuenta y por número de celular
 *   (la referencia única del lote), con el celular confirmado y sin pasar el tope de personas, todo en
 *   la misma sentencia que escribe.
 */
export const CLAVE_PROMO = 'promo_carreras';
export const REGLA_PROMO = 'promo-carreras';

export type PromoCarreras = {
  activa: boolean;
  /** UTC, «AAAA-MM-DD HH:MM:SS», como la base. */
  desde: string;
  hasta: string;
  carreras: number;
  /** Centavos de dólar. */
  monto: number;
  /** Cuántas personas como máximo. */
  tope: number;
  pais: string;
  vigenciaDias: number;
};

const FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const entre = (v: unknown, min: number, max: number) =>
  Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;

export async function leerPromo(db: D1Database): Promise<PromoCarreras | null> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_PROMO)
    .first<{ valor: string }>();
  if (!f) return null;
  try {
    const p = JSON.parse(f.valor) as PromoCarreras;
    return esPromo(p) ? p : null;
  } catch {
    console.error('promo de carreras: la configuración no se puede leer');
    return null;
  }
}

export function esPromo(p: PromoCarreras): boolean {
  return (
    typeof p.activa === 'boolean' &&
    FECHA.test(p.desde) &&
    FECHA.test(p.hasta) &&
    p.desde < p.hasta &&
    entre(p.carreras, 1, 100) &&
    entre(p.monto, 1, 2_000) &&
    entre(p.tope, 0, 2_000) &&
    entre(p.vigenciaDias, 1, 365) &&
    /^[A-Z]{2}$/.test(p.pais)
  );
}

export async function guardarPromo(db: D1Database, autorId: string, p: PromoCarreras) {
  const antes = await leerPromo(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(CLAVE_PROMO, JSON.stringify(p)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'promo_carreras', 'config:${CLAVE_PROMO}', ?, ?)`,
      )
      .bind(autorId, antes ? JSON.stringify(antes) : null, JSON.stringify(p)),
  ]);
}

const ahoraSql = (ahora: Date) => ahora.toISOString().replace('T', ' ').slice(0, 19);
export const promoCorre = (p: PromoCarreras | null, ahora = new Date()): p is PromoCarreras =>
  !!p && p.activa && ahoraSql(ahora) >= p.desde && ahoraSql(ahora) <= p.hasta;

async function carrerasDe(db: D1Database, clienteId: string): Promise<number> {
  const f = await db
    .prepare(
      'SELECT COUNT(*) AS n FROM saldo_fidelidad_viajes WHERE regla_id = ? AND cliente_id = ?',
    )
    .bind(REGLA_PROMO, clienteId)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

async function premios(db: D1Database): Promise<number> {
  const f = await db
    .prepare('SELECT COUNT(*) AS n FROM saldo_cliente_lotes WHERE regla_id = ?')
    .bind(REGLA_PROMO)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/** Entrega el premio si ya hizo las carreras. Devuelve el monto o 0. Nunca lanza. */
export async function entregarPromo(
  env: Env | undefined,
  db: D1Database,
  clienteId: string,
  ahora = new Date(),
): Promise<number> {
  try {
    const p = await leerPromo(db);
    if (!promoCorre(p, ahora)) return 0;
    if ((await carrerasDe(db, clienteId)) < p.carreras) return 0;
    const u = await db
      .prepare(
        `SELECT u.telefono, u.telefono_canonico FROM usuarios u
          WHERE u.id = ? AND u.rol = 'cliente' AND u.activo = 1 AND u.telefono_verificado_en IS NOT NULL
            AND ${CUENTA_RECIBE_REGALO_SQL}`,
      )
      .bind(clienteId)
      .first<{ telefono: string | null; telefono_canonico: string | null }>();
    const tel = u ? await huellaTelefono(u.telefono_canonico ?? u.telefono) : null;
    if (!tel) return 0;
    await asegurarLotes(db, clienteId);
    const loteId = nuevoId();
    const [ins] = await db.batch([
      db
        .prepare(
          // Una por número (movimiento_ref es único), una por cuenta y dentro del tope.
          `INSERT OR IGNORE INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, monto_inicial, restante, vence_en, movimiento_ref)
           SELECT ?1, ?2, '${MONEDA_SALDO_DIVOOX}', 'regalo', 'fidelidad', '${REGLA_PROMO}', ?3, ?3,
                  datetime('now', '+' || ?4 || ' days'), ?5
            WHERE NOT EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = ?2 AND l.regla_id = '${REGLA_PROMO}')
              AND (SELECT COUNT(*) FROM saldo_cliente_lotes l WHERE l.regla_id = '${REGLA_PROMO}') < ?6`,
        )
        .bind(loteId, clienteId, p.monto, p.vigenciaDias, `${REGLA_PROMO}:${tel}`, p.tope),
      sentenciaMovimientoDeLote(db, loteId, 'Premio por tus carreras'),
    ]);
    if (!ins?.meta.changes) return 0;
    if (env)
      await notificar(env, db, { id: clienteId, app: 'cliente' }, (i) => ({
        titulo: i === 'en' ? 'You earned your gift' : 'Te ganaste tu regalo',
        cuerpo:
          i === 'en'
            ? `You completed ${p.carreras} rides: ${formatearMonto(p.monto, MONEDA_SALDO_DIVOOX, i)} of Divoox Balance for your next rides.`
            : `Completaste ${p.carreras} carreras: tienes ${formatearMonto(p.monto, MONEDA_SALDO_DIVOOX, i)} de Saldo Divoox para tus próximos viajes.`,
        datos: { tipo: 'saldo_divoox' },
        canal: 'dinero',
        promocional: true,
      })).catch((e: unknown) => console.error('promo de carreras: aviso', String(e)));
    return p.monto;
  } catch (e) {
    console.error('promo de carreras: no se pudo entregar', clienteId, String(e));
    return 0;
  }
}

/** Al cerrar un viaje: lo cuenta si es real, pagado por el pasajero y dentro de la promo. */
export async function contarViajePromo(
  env: Env | undefined,
  db: D1Database,
  q: { operacionId: string; conductorId: string },
  ahora = new Date(),
) {
  try {
    const p = await leerPromo(db);
    if (!promoCorre(p, ahora)) return null;
    const op = await db
      .prepare(
        `SELECT o.cliente_id FROM operaciones o JOIN zonas z ON z.id = o.zona_id
          WHERE o.id = ?1 AND o.tipo_operacion = 'viaje_pasajero' AND o.estado_general = 'terminada'
            AND z.pais = ?2
            AND NOT EXISTS (SELECT 1 FROM usos_saldo_divoox s WHERE s.operacion_id = o.id AND s.estado <> 'liberado')
            AND NOT EXISTS (SELECT 1 FROM usos_cupon_divoox c WHERE c.operacion_id = o.id AND c.estado <> 'liberado')`,
      )
      .bind(q.operacionId, p.pais)
      .first<{ cliente_id: string }>();
    if (!op) return null;
    const medida = await medirViajeReal(db, { ...q, alTerminar: true });
    if (!medida || medida.motivos.length > 0) return null;
    await db
      .prepare(
        `INSERT OR IGNORE INTO saldo_fidelidad_viajes (operacion_id, regla_id, cliente_id, numero)
         SELECT ?1, ?2, ?3, (SELECT COUNT(*) + 1 FROM saldo_fidelidad_viajes WHERE regla_id = ?2 AND cliente_id = ?3)`,
      )
      .bind(`promo:${q.operacionId}`, REGLA_PROMO, op.cliente_id)
      .run();
    return {
      carreras: await carrerasDe(db, op.cliente_id),
      premio: await entregarPromo(env, db, op.cliente_id, ahora),
    };
  } catch (e) {
    console.error('promo de carreras: no se pudo contar el viaje', String(e));
    return null;
  }
}

/**
 * Para la tarjeta regalo del cliente: cuánto le falta para ganarse la promo, o null si no hay nada que
 * prometer (apagada, fuera de fecha, otro país, ya la ganó o se llenó el tope).
 */
export async function promoPendiente(
  db: D1Database,
  clienteId: string,
  idioma: 'es' | 'en',
  ahora = new Date(),
): Promise<{ monto: number; falta: string[] } | null> {
  const p = await leerPromo(db);
  if (!promoCorre(p, ahora)) return null;
  const u = await db
    .prepare(
      `SELECT u.telefono_verificado_en AS verificado, z.pais,
              EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.regla_id = '${REGLA_PROMO}') AS ya
         FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id
        WHERE u.id = ? AND u.rol = 'cliente' AND ${CUENTA_RECIBE_REGALO_SQL}`,
    )
    .bind(clienteId)
    .first<{ verificado: string | null; pais: string | null; ya: number }>();
  if (!u || Number(u.ya) || u.pais !== p.pais || (await premios(db)) >= p.tope) return null;
  const quedan = Math.max(0, p.carreras - (await carrerasDe(db, clienteId)));
  const falta: string[] = [];
  if (quedan > 0)
    falta.push(
      idioma === 'en'
        ? `take ${quedan} more paid ${quedan === 1 ? 'ride' : 'rides'}`
        : `hacer ${quedan} ${quedan === 1 ? 'carrera pagada' : 'carreras pagadas'}`,
    );
  if (!u.verificado) falta.push(idioma === 'en' ? 'confirm your phone' : 'confirmar tu celular');
  return falta.length ? { monto: p.monto, falta } : null;
}

/**
 * Lo que Camila sabe de la promo, solo mientras corre y queda cupo. Las fechas y los números salen de
 * la configuración: nada que actualizar a mano en su conocimiento.
 */
export async function promoParaCamila(db: D1Database, ahora = new Date()): Promise<string> {
  const p = await leerPromo(db);
  if (!promoCorre(p, ahora) || (await premios(db)) >= p.tope) return '';
  const dia = new Date(`${p.hasta.replace(' ', 'T')}Z`).toLocaleDateString('es-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Caracas',
  });
  return `- Promoción de carreras (solo Venezuela, hasta el ${dia}, hora de Venezuela): un cliente que haga ${p.carreras} carreras pagadas en moto o carro recibe ${formatearMonto(p.monto, MONEDA_SALDO_DIVOOX)} de Saldo Divoox, una sola vez por persona y por número, con su celular confirmado. Una carrera pagada con regalo o con Saldo Divoox no cuenta. El cupo es limitado y el saldo ganado dura ${p.vigenciaDias} días. Su tarjeta regalo en el inicio de la app le dice cuántas carreras le faltan. Dilo solo si preguntan por promociones, regalos o saldo, y no prometas más que esto.`;
}

/** Para el panel: la configuración y cómo va. */
export async function estadoPromo(db: D1Database) {
  const [entregados, enCamino] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE regla_id = '${REGLA_PROMO}'`,
    ),
    db.prepare(
      `SELECT COUNT(DISTINCT cliente_id) AS n FROM saldo_fidelidad_viajes v WHERE v.regla_id = '${REGLA_PROMO}'
        AND NOT EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = v.cliente_id AND l.regla_id = v.regla_id)`,
    ),
  ]);
  const e = (entregados?.results?.[0] ?? {}) as { n?: number; s?: number };
  return {
    config: await leerPromo(db),
    entregados: Number(e.n ?? 0),
    gastado: Number(e.s ?? 0),
    enCamino: Number((enCamino?.results?.[0] as { n?: number } | undefined)?.n ?? 0),
  };
}

/**
 * C-REGALO-VIEJO-VENCE (7 dic 2026, Richard: «la promoción debería de vencerse el día 17»): el regalo
 * de bienvenida que los clientes tienen sin usar vence como tarde en `config.bono_bienvenida_saldo_vence`.
 * Sin la fila, nada cambia. Solo escribe los lotes que pasan de esa fecha.
 */
export const CLAVE_VENCE_BIENVENIDA = 'bono_bienvenida_saldo_vence';
// A las cuentas de conductor no se les acorta: su regalo de cliente intacto pasa a su saldo de
// conductor (C-BONO-PASA-A-CONDUCTOR) y vencido contaría como ya cobrado.
export async function recortarRegaloBienvenida(db: D1Database): Promise<number> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_VENCE_BIENVENIDA)
    .first<{ valor: string }>();
  const fin = (f?.valor ?? '').trim();
  if (!FECHA.test(fin)) return 0;
  const r = await db
    .prepare(
      `UPDATE saldo_cliente_lotes SET vence_en = ?1
        WHERE vence_en IS NOT NULL AND restante > 0 AND vence_en > ?1
          AND tipo = 'regalo' AND origen = 'bienvenida'
          AND NOT EXISTS (SELECT 1 FROM usuarios u
                           WHERE u.id = saldo_cliente_lotes.cliente_id AND u.rol = 'repartidor')`,
    )
    .bind(fin)
    .run();
  return Number(r.meta.changes ?? 0);
}
