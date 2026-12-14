import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';

/**
 * C-PEDIR-NO-QUITA-VERDE (30 nov 2026, EMERGENCIA de Victor VE-TUC-000008, orden de Richard por
 * Gerencia) — todos los países. «Pedir de nuevo» UNA foto o documento de un conductor NO le quita el
 * permiso de trabajar:
 * - queda un pedido de reemplazo con su plazo (7 días por defecto, configurable en `config`);
 * - mientras corre el plazo no lo bloquea nada;
 * - al vencer sin la foto nueva, el reloj pone un bloqueo (`conductor_bloqueos`, el mismo que lee el
 *   reparto) y se le avisa;
 * - si el equipo marca «bloquear hasta que lo mande» (por ejemplo, una cédula falsa), el bloqueo va
 *   en el momento;
 * - al subir lo pedido, el pedido se cierra y su bloqueo se levanta solo. La foto nueva entra sola a
 *   la revisión que ya estaba (el vehículo no vuelve a «enviar a revisión»).
 */
export const CLAVE_DIAS_REEMPLAZO = 'verificacion:reemplazo_dias';
export const DIAS_REEMPLAZO_DE_FABRICA = 7;
/** El robot del reloj: cuántos pedidos vencidos atiende por vuelta (cada uno, 3 escrituras y un aviso). */
export const LOTE_VENCIDOS = 25;
/** Quién figura como autor del bloqueo automático (el que pidió la foto). */
const MOTIVO_BLOQUEO = (clave: string) => `pedido_reemplazo:${clave}`;

/** Qué pasos del asistente de fotos y qué documentos del vehículo cumplen cada pedido. */
export const CUMPLE_PEDIDO: Readonly<Record<string, readonly string[]>> = {
  cedula: ['doc_frente', 'doc_reverso'],
  cara: ['cara'],
  licencia: ['licencia_frente', 'licencia_reverso'],
  seguro: ['seguro'],
  foto_frente: ['foto_frente'],
  foto_placa: ['foto_placa'],
  foto_interior: ['foto_interior'],
  foto_equipo_frio: ['foto_equipo_frio'],
  permiso_sanitario: ['permiso_sanitario'],
  registro: ['registro'],
  vehiculo: ['foto_frente', 'foto_placa'],
};

/** Los pedidos que cumple subir este paso o este documento. */
export function pedidosQueCumple(subido: string): string[] {
  return Object.entries(CUMPLE_PEDIDO)
    .filter(([, pasos]) => pasos.includes(subido))
    .map(([clave]) => clave);
}

/** El plazo vigente en días (1 a 30; sin valor o inválido, 7). */
export async function diasReemplazo(db: D1Database): Promise<number> {
  const fila = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_DIAS_REEMPLAZO)
    .first<{ valor: string }>();
  const n = Number(fila?.valor);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : DIAS_REEMPLAZO_DE_FABRICA;
}

export async function guardarDiasReemplazo(db: D1Database, dias: number) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_DIAS_REEMPLAZO, String(dias))
    .run();
}

/**
 * Abre (o renueva) el pedido de esa pieza. Si `bloquear`, el bloqueo va ya. Devuelve el vencimiento.
 * Un pedido abierto de la misma pieza se reemplaza por el nuevo (no se acumulan dos).
 */
export async function abrirPedido(
  db: D1Database,
  p: { conductorId: string; clave: string; motivo: string; bloquear: boolean; actorId: string },
): Promise<{ venceEn: string; dias: number; bloqueado: boolean }> {
  const dias = await diasReemplazo(db);
  const id = nuevoId();
  const bloqueoId = p.bloquear ? nuevoId() : null;
  const venceEn = new Date(Date.now() + dias * 86_400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  await db.batch([
    // El pedido anterior de la misma pieza se cierra (y su bloqueo se levanta): manda el nuevo.
    db
      .prepare(
        `UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ?
          WHERE levantado_en IS NULL AND id IN (SELECT bloqueo_id FROM pedidos_reemplazo
            WHERE conductor_id = ? AND clave = ? AND resuelto_en IS NULL AND bloqueo_id IS NOT NULL)`,
      )
      .bind(p.actorId, p.conductorId, p.clave),
    db
      .prepare(
        "UPDATE pedidos_reemplazo SET resuelto_en = datetime('now') WHERE conductor_id = ? AND clave = ? AND resuelto_en IS NULL",
      )
      .bind(p.conductorId, p.clave),
    ...(bloqueoId
      ? [
          db
            .prepare(
              'INSERT INTO conductor_bloqueos (id, conductor_id, servicio_id, motivo, creado_por) VALUES (?, ?, NULL, ?, ?)',
            )
            .bind(bloqueoId, p.conductorId, MOTIVO_BLOQUEO(p.clave), p.actorId),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, bloquear_ya, bloqueo_id, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        p.conductorId,
        p.clave,
        p.motivo,
        venceEn,
        p.bloquear ? 1 : 0,
        bloqueoId,
        p.actorId,
      ),
  ]);
  return { venceEn, dias, bloqueado: p.bloquear };
}

/**
 * El conductor subió un paso o un documento: se cierran los pedidos que cumple y se levantan sus
 * bloqueos. Devuelve cuántos cerró. Barato si no tiene pedidos abiertos (una lectura por índice).
 */
export async function cumplirPedidos(
  db: D1Database,
  conductorId: string,
  subido: string,
): Promise<number> {
  const claves = pedidosQueCumple(subido);
  if (!claves.length) return 0;
  const marcas = claves.map(() => '?').join(',');
  const { results } = await db
    .prepare(
      `SELECT id, bloqueo_id FROM pedidos_reemplazo
        WHERE conductor_id = ? AND resuelto_en IS NULL AND clave IN (${marcas})`,
    )
    .bind(conductorId, ...claves)
    .all<{ id: string; bloqueo_id: string | null }>();
  if (!results.length) return 0;
  await db.batch(
    results.flatMap((r) => [
      db
        .prepare("UPDATE pedidos_reemplazo SET resuelto_en = datetime('now') WHERE id = ?")
        .bind(r.id),
      ...(r.bloqueo_id
        ? [
            db
              .prepare(
                "UPDATE conductor_bloqueos SET levantado_en = datetime('now') WHERE id = ? AND levantado_en IS NULL",
              )
              .bind(r.bloqueo_id),
          ]
        : []),
    ]),
  );
  return results.length;
}

/** Los pedidos abiertos de un conductor (para la ficha del panel y la de Driver). */
export async function pedidosAbiertos(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT p.clave, p.motivo, p.vence_en, p.bloquear_ya,
              (b.id IS NOT NULL AND b.levantado_en IS NULL) AS bloquea
         FROM pedidos_reemplazo p LEFT JOIN conductor_bloqueos b ON b.id = p.bloqueo_id
        WHERE p.conductor_id = ? AND p.resuelto_en IS NULL ORDER BY p.vence_en`,
    )
    .bind(conductorId)
    .all<{
      clave: string;
      motivo: string;
      vence_en: string;
      bloquear_ya: number;
      bloquea: number;
    }>();
  return results.map((r) => ({
    clave: r.clave,
    motivo: r.motivo,
    venceEn: r.vence_en,
    bloquea: Number(r.bloquea) === 1,
  }));
}

/**
 * El reloj (cada hora): los pedidos vencidos sin reemplazo pasan a bloquear, con su aviso. De a
 * LOTE_VENCIDOS. Devuelve cuántas filas escribió.
 */
export async function vencerPedidos(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT id, conductor_id, clave, creado_por FROM pedidos_reemplazo
        WHERE resuelto_en IS NULL AND bloqueo_id IS NULL AND vence_en <= datetime('now')
        ORDER BY vence_en LIMIT ${LOTE_VENCIDOS}`,
    )
    .all<{ id: string; conductor_id: string; clave: string; creado_por: string | null }>();
  let escritas = 0;
  for (const r of results) {
    const bloqueoId = nuevoId();
    await db.batch([
      db
        .prepare(
          `INSERT INTO conductor_bloqueos (id, conductor_id, servicio_id, motivo, creado_por)
           SELECT ?, ?, NULL, ?, COALESCE(?, (SELECT id FROM usuarios WHERE rol = 'admin' ORDER BY creado_en LIMIT 1))`,
        )
        .bind(bloqueoId, r.conductor_id, MOTIVO_BLOQUEO(r.clave), r.creado_por),
      db
        .prepare('UPDATE pedidos_reemplazo SET bloqueo_id = ? WHERE id = ? AND bloqueo_id IS NULL')
        .bind(bloqueoId, r.id),
    ]);
    escritas += 2;
    await notificar(env, db, { id: r.conductor_id, app: 'repartidor' }, (i) =>
      i === 'en'
        ? {
            titulo: 'You are paused until you send it',
            cuerpo:
              'The time to send what we asked for again is over. Send it in Divoox Driver and you can work again right away.',
            datos: { tipo: 'papeles', documento: r.clave },
          }
        : {
            titulo: 'Quedaste en pausa hasta que lo mandes',
            cuerpo:
              'Se cumplió el plazo para mandar lo que te pedimos de nuevo. Envíalo en Divoox Driver y vuelves a trabajar al momento.',
            datos: { tipo: 'papeles', documento: r.clave },
          },
    ).catch((e: unknown) => console.error('pedido de reemplazo vencido: aviso', String(e)));
  }
  return escritas;
}
