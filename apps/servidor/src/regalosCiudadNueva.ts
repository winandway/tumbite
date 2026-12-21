import { MONEDA_SALDO_DIVOOX } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-CIUDAD-NACE-CON-REGALOS (30 nov 2026, roadmap 0.46b, orden de Richard por Gerencia) — todos los
 * países con ciudades en dólares. Toda ciudad NUEVA nace con los tres regalos de bienvenida de 5 US$
 * encendidos (cliente, conductor y negocio), con el presupuesto y el tope del día de las ciudades que ya
 * los tienen. Una ciudad en otra moneda no nace con regalos: 500 centavos no son 5 dólares ahí, y su
 * monto lo decide el equipo en el panel.
 *
 * Solo escribe lo que falta (INSERT OR IGNORE): una ciudad que ya existía, o un regalo que el equipo ya
 * configuró o apagó a propósito, nunca se toca. Se llama SOLO cuando la ciudad acaba de crearse.
 *
 * C-REGALOS-TOPE-ZONA (9 dic 2026): desde la bola de nieve de Guayana, los tres regalos nacen
 * PREPARADOS PERO APAGADOS, y entre los tres caben en el tope de la zona (100 USD de presupuesto y
 * 25 USD al día). Los enciende solo el dueño, con su firma y su motivo (`topeRegalosZona.ts`).
 *
 * C-REGALO-VENEZUELA (10 dic 2026, orden de Richard: «todo conductor nuevo de toda Venezuela recibe
 * 5 US$ hasta nuevo aviso»): en Venezuela el regalo del CONDUCTOR nace encendido. Cliente y negocio
 * siguen preparados y apagados. Se detiene poniendo `config.regalo_conductor_ve` en '0' (las ciudades
 * que ya lo tienen encendido se apagan en el panel).
 *
 * C-REGALO-CONDUCTOR-VE-UN-DOLAR (20 dic 2026, palabras de Richard: «todos los usuarios nuevos de Puerto
 * Ordaz y del Vigía deben de tener $1… solo $1, no hay que ponerle más saldo, estamos probando…
 * generalmente era $1 en todas las partes de Venezuela») — Venezuela. El regalo del conductor nace en
 * 1 US$, y las ciudades que lo tenían en más bajan a 1 US$ una sola vez (`regaloConductorVeAUnDolar`).
 * El monto de una ciudad lo sigue pudiendo cambiar el dueño en el panel, con su firma.
 */
export const REGALOS_DE_FABRICA = {
  /** 5 US$ en centavos, 30 días de vigencia. */
  monto: 500,
  vigenciaDias: 30,
  cliente: { presupuesto: 4000, topeDiario: 1000 },
  conductor: { presupuesto: 4000, topeDiario: 1000 },
  negocio: { presupuesto: 2000, topeDiario: 500 },
} as const;

export const REGALO_CONDUCTOR_VE = {
  /** 1 US$ en centavos (C-REGALO-CONDUCTOR-VE-UN-DOLAR). Nunca más sin orden escrita de Richard. */
  monto: 100,
  presupuesto: 1_000_000,
  topeDiario: 30_000,
  vigenciaDias: 30,
  /** Cuando se dio la orden: desde aquí toda cuenta es «nueva», también la que esperaba su ciudad. */
  desde: '2026-12-11 04:16:32',
  llave: 'regalo_conductor_ve',
  /** La marca de que las ciudades que regalaban más ya bajaron a 1 US$ (se hace una sola vez por base). */
  llaveUnDolar: 'regalo_conductor_ve_un_dolar',
} as const;

/**
 * C-REGALO-COMERCIO-VENEZUELA (12 dic 2026, palabras de Richard: «todo el que venga nuevo, restaurante,
 * ferretería, supermercado, todo el mundo se le cargan $5 para que pruebe») — Venezuela. El regalo del
 * NEGOCIO nace encendido en toda ciudad de Venezuela, también en las que se abran después, sin que
 * nadie cree la regla a mano. Sin vencimiento (C-REGALO-COMERCIO-NO-VENCE). Con el presupuesto y el
 * tope del día de las ciudades que ya lo tenían. Se detiene poniendo `config.regalo_comercio_ve` en '0'.
 */
export const REGALO_COMERCIO_VE = {
  monto: 500,
  presupuesto: 10_000,
  topeDiario: 2_500,
  /** El día de la orden: el negocio registrado desde aquí es «nuevo» en una ciudad que no tenía regla. */
  desde: '2026-12-12 00:00:00',
  llave: 'regalo_comercio_ve',
} as const;

const ROBOT = 'robot-zonas';

/** El regalo del negocio de una ciudad de Venezuela, encendido, y su rastro en la auditoría. */
function sentenciasRegaloComercioVe(db: D1Database, zonaId: string, autorId: string | null) {
  const r = REGALO_COMERCIO_VE;
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                      tope_diario, vigencia_dias, encendido_en)
         VALUES (?, ?, ?, 1, ?, ?, NULL, ?)`,
      )
      .bind(zonaId, r.monto, r.presupuesto, autorId, r.topeDiario, r.desde),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?, 'regalo_comercio_nuevo', ?, NULL, ? WHERE changes() = 1`,
      )
      .bind(
        autorId ?? ROBOT,
        `regalo-comercio-nuevo:${zonaId}`,
        JSON.stringify({
          ...r,
          motivo: 'Orden de Richard del 12 dic: todo negocio nuevo de Venezuela',
        }),
      ),
  ];
}

/**
 * Toda ciudad activa de Venezuela que no tiene fila del regalo del negocio la recibe encendida, con su
 * auditoría. Una fila que ya existe (apagada a propósito o con otros montos) nunca se toca. Sin
 * ciudades por cubrir, solo lee.
 */
export async function regaloComercioVenezuela(
  env: Pick<Env, 'REGALOS_CIUDAD_NUEVA'> | undefined,
  db: D1Database,
): Promise<string[]> {
  if (env?.REGALOS_CIUDAD_NUEVA === '0') return [];
  const { results } = await db
    .prepare(
      `SELECT z.id FROM zonas z
        WHERE z.pais = 'VE' AND z.activa = 1 AND z.moneda = '${MONEDA_SALDO_DIVOOX}'
          AND NOT EXISTS (SELECT 1 FROM regalo_comercio_nuevo g WHERE g.zona_id = z.id)
          AND NOT EXISTS (SELECT 1 FROM config c WHERE c.clave = '${REGALO_COMERCIO_VE.llave}' AND c.valor = '0')
        LIMIT 50`,
    )
    .all<{ id: string }>();
  if (!results.length) return [];
  await asegurarRobot(db);
  await db.batch(results.flatMap((z) => sentenciasRegaloComercioVe(db, z.id, ROBOT)));
  return results.map((z) => z.id);
}

/**
 * Toda ciudad activa de Venezuela que no tiene fila del regalo del conductor la recibe encendida, con su
 * auditoría. Cubre las ciudades que nacen por guion o semilla, sin pasar por el panel. Una fila que ya
 * existe (apagada a propósito o con otros montos) nunca se toca. Sin ciudades por cubrir, solo lee.
 */
export async function regaloConductorVenezuela(
  env: Pick<Env, 'REGALOS_CIUDAD_NUEVA'> | undefined,
  db: D1Database,
): Promise<string[]> {
  if (env?.REGALOS_CIUDAD_NUEVA === '0') return [];
  const r = REGALO_CONDUCTOR_VE;
  const { results } = await db
    .prepare(
      `SELECT z.id FROM zonas z
        WHERE z.pais = 'VE' AND z.activa = 1 AND z.moneda = '${MONEDA_SALDO_DIVOOX}'
          AND NOT EXISTS (SELECT 1 FROM regalo_conductor_nuevo g WHERE g.zona_id = z.id)
          AND NOT EXISTS (SELECT 1 FROM config c WHERE c.clave = '${r.llave}' AND c.valor = '0')
        LIMIT 50`,
    )
    .all<{ id: string }>();
  if (!results.length) return [];
  await asegurarRobot(db);
  await db.batch(results.flatMap((z) => sentenciasRegaloVe(db, z.id, ROBOT)));
  return results.map((z) => z.id);
}

/**
 * C-REGALO-CONDUCTOR-VE-UN-DOLAR — Venezuela. Toda ciudad de Venezuela cuyo regalo del conductor pasa de
 * 1 US$ baja a 1 US$, encendida o apagada, con su auditoría (antes y después). Solo cambia el monto:
 * presupuesto, tope del día, vigencia y fecha de encendido quedan como estaban. Lo que un conductor ya
 * recibió no se toca. Corre UNA vez por base (deja su marca en `config`); después solo lee una fila, y
 * lo que el dueño cambie en el panel se respeta.
 */
export async function regaloConductorVeAUnDolar(db: D1Database): Promise<string[]> {
  const r = REGALO_CONDUCTOR_VE;
  const hecho = await db
    .prepare('SELECT 1 AS si FROM config WHERE clave = ?')
    .bind(r.llaveUnDolar)
    .first<{ si: number }>();
  if (hecho) return [];
  const { results } = await db
    .prepare(
      `SELECT g.zona_id AS id, g.monto FROM regalo_conductor_nuevo g
         JOIN zonas z ON z.id = g.zona_id
        WHERE z.pais = 'VE' AND z.moneda = '${MONEDA_SALDO_DIVOOX}' AND g.monto > ?
        ORDER BY g.zona_id`,
    )
    .bind(r.monto)
    .all<{ id: string; monto: number }>();
  if (results.length) await asegurarRobot(db);
  await db.batch([
    ...results.flatMap((z) => [
      db
        .prepare(
          `UPDATE regalo_conductor_nuevo SET monto = ?, actualizado_por = ?, actualizado_en = datetime('now')
            WHERE zona_id = ? AND monto > ?`,
        )
        .bind(r.monto, ROBOT, z.id, r.monto),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           SELECT ?, 'regalo_conductor_nuevo', ?, ?, ? WHERE changes() = 1`,
        )
        .bind(
          ROBOT,
          `regalo-conductor-nuevo:${z.id}`,
          JSON.stringify({ monto: z.monto }),
          JSON.stringify({
            monto: r.monto,
            motivo: 'Orden de Richard del 20 dic: 1 US$ al conductor nuevo en toda Venezuela',
          }),
        ),
    ]),
    db
      .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, datetime('now'))")
      .bind(r.llaveUnDolar),
  ]);
  return results.map((z) => z.id);
}

/** La cuenta del robot de zonas que firma la auditoría (apagada y sin clave). */
const asegurarRobot = (db: D1Database) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.zonas@divoox.invalid', 'Divoox (zonas)', 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT)
    .run();

/** El regalo del conductor de una ciudad de Venezuela, encendido, y su rastro en la auditoría. */
function sentenciasRegaloVe(db: D1Database, zonaId: string, autorId: string | null) {
  const r = REGALO_CONDUCTOR_VE;
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                       tope_diario, vigencia_dias, encendido_en)
         VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
      )
      .bind(zonaId, r.monto, r.presupuesto, autorId, r.topeDiario, r.vigenciaDias, r.desde),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?, 'regalo_conductor_nuevo', ?, NULL, ? WHERE changes() = 1`,
      )
      .bind(
        autorId ?? ROBOT,
        `regalo-conductor-nuevo:${zonaId}`,
        JSON.stringify({ ...r, motivo: 'Orden de Richard del 10 dic: toda Venezuela' }),
      ),
  ];
}

export async function encenderRegalosDeFabrica(
  env: Pick<Env, 'REGALOS_CIUDAD_NUEVA'> | undefined,
  db: D1Database,
  zonaId: string,
  autorId: string | null,
): Promise<boolean> {
  if (env?.REGALOS_CIUDAD_NUEVA === '0') return false;
  const z = await db
    .prepare(
      `SELECT moneda, pais, EXISTS (SELECT 1 FROM config WHERE clave = ?2 AND valor = '0') AS detenido,
              EXISTS (SELECT 1 FROM config WHERE clave = ?3 AND valor = '0') AS comercio_detenido
         FROM zonas WHERE id = ?1`,
    )
    .bind(zonaId, REGALO_CONDUCTOR_VE.llave, REGALO_COMERCIO_VE.llave)
    .first<{ moneda: string | null; pais: string; detenido: number; comercio_detenido: number }>();
  if (!z || (z.moneda ?? '').toUpperCase() !== MONEDA_SALDO_DIVOOX) return false;
  const r = REGALOS_DE_FABRICA;
  // Va primero: el regalo apagado de abajo es INSERT OR IGNORE y no pisa este.
  const encendidoVe = z.pais === 'VE' && !Number(z.detenido);
  // C-REGALO-COMERCIO-VENEZUELA: y el del negocio, igual.
  const comercioVe = z.pais === 'VE' && !Number(z.comercio_detenido);
  if ((encendidoVe || comercioVe) && !autorId) await asegurarRobot(db);
  const venezuela = [
    ...(encendidoVe ? sentenciasRegaloVe(db, zonaId, autorId) : []),
    ...(comercioVe ? sentenciasRegaloComercioVe(db, zonaId, autorId) : []),
  ];
  await db.batch([
    ...venezuela,
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida,
                                                    presupuesto, tope_diario, actualizado_por)
         VALUES (?1, 'bienvenida', ?2, ?3, '${MONEDA_SALDO_DIVOOX}', ?4, 0, ?5, ?6, ?7)`,
      )
      .bind(
        `bienvenida:${zonaId}`,
        zonaId,
        r.monto,
        r.vigenciaDias,
        r.cliente.presupuesto,
        r.cliente.topeDiario,
        autorId,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                       tope_diario, vigencia_dias)
         VALUES (?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(
        zonaId,
        // C-REGALO-CONDUCTOR-VE-UN-DOLAR: en Venezuela, también la fila que nace apagada.
        z.pais === 'VE' ? REGALO_CONDUCTOR_VE.monto : r.monto,
        r.conductor.presupuesto,
        autorId,
        r.conductor.topeDiario,
        r.vigenciaDias,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                      tope_diario, vigencia_dias)
         VALUES (?, ?, ?, 0, ?, ?, NULL)`,
      )
      .bind(zonaId, r.monto, r.negocio.presupuesto, autorId, r.negocio.topeDiario),
  ]);
  return true;
}
