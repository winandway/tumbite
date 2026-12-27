import type { Env } from './env';
import {
  LO_PEDIDO_YA_LLEGO,
  MARCA_RECORDATORIO,
  DIAS_ENTRE_RECORDATORIOS,
  esDeDiaEn,
  nombresDeLoPedido,
  textoLoPedido,
} from './documentosEsperando';
import { zonaRealSql } from './cuentaPais';
import { notificar } from './notificaciones';
import { APRUEBAN_SIN_MIRAR, datosDelPedido, diasReemplazo } from './pedidosReemplazo';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';

/**
 * C-PEDIDO-SE-SUBE (26 dic 2026, Richard: «vamos a desatascarlos a todas las personas que tengan ese
 * problema») — todos los países. A quien se le pidió de nuevo algo de su vehículo o el seguro ANTES de
 * que su app le enseñara dónde subirlo no se le puede cobrar el plazo: no tenía forma de cumplirlo.
 *
 * Lo hace el reloj, una sola vez por pedido, sobre los que ya estaban abiertos la primera vez que corre
 * (la fecha queda guardada). Con su registro en la auditoría; nadie toca la base a mano.
 *  1. Quita la pausa y le da el plazo completo otra vez. El pedido sigue abierto: todavía hay que
 *     mandarlo. Lo que el equipo marcó «bloquear hasta que lo mande» (algo grave) no se toca, ni la
 *     cédula, la cara o la licencia: esas sí se podían subir, y nada se aprueba.
 *  2. Un solo aviso por persona, con todo lo que tiene pedido, de día en su zona, por la app.
 */
export const CLAVE_CORTE_DESTRABE = 'verificacion:destrabe_pedidos_corte';
export const ACCION_DESTRABE = 'kyc.pedido_destrabado';
export const MARCA_DESTRABE = -4;
export const LOTE_DESTRABE = 25;
/** Cada pedido: marca, pausa, plazo y auditoría. Cada aviso: su marca, la del recordatorio y la campana. */
export const PRESUPUESTO_DESTRABE = LOTE_DESTRABE * 4 + LOTE_DESTRABE * 3 + 2;

const SIN_MIRAR_SQL = APRUEBAN_SIN_MIRAR.map((x) => `'${x}'`).join(', ');
const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

type Opciones = { ahora?: Date; notificar?: typeof notificar };

export async function destrabarPedidos(env: Env, db: D1Database, o: Opciones = {}) {
  const ahora = o.ahora ?? new Date();
  const corte = await corteDelDestrabe(db, ahora);
  const quitadas = await darOtraOportunidad(db, corte, ahora);
  const avisos = await avisarUnaVez(env, db, corte, ahora, o.notificar ?? notificar);
  return { ...quitadas, avisos };
}

/** La fecha de la primera vuelta: lo que se pida después ya nace con su botón y su plazo normal. */
async function corteDelDestrabe(db: D1Database, ahora: Date): Promise<string> {
  const leer = () =>
    db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_CORTE_DESTRABE)
      .first<{ valor: string }>();
  const ya = await leer();
  if (ya) return ya.valor;
  await db
    .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_CORTE_DESTRABE, sqlFecha(ahora))
    .run();
  return (await leer())?.valor ?? sqlFecha(ahora);
}

async function darOtraOportunidad(db: D1Database, corte: string, ahora: Date) {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.conductor_id, p.clave, p.vence_en, p.bloqueo_id
         FROM pedidos_reemplazo p LEFT JOIN conductor_bloqueos b ON b.id = p.bloqueo_id
        WHERE p.resuelto_en IS NULL AND p.creado_en <= ? AND p.bloquear_ya = 0
          AND p.clave NOT IN ('cedula', 'cara', 'licencia')
          AND COALESCE(p.creado_por, '') NOT IN (${SIN_MIRAR_SQL})
          AND (p.bloqueo_id IS NULL OR b.levantado_en IS NULL)
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.documento_id = 'destrabe|' || p.id AND a.dias = ${MARCA_DESTRABE})
        ORDER BY (p.bloqueo_id IS NULL), p.creado_en LIMIT ${LOTE_DESTRABE}`,
    )
    .bind(corte)
    .all<{
      id: string;
      conductor_id: string;
      clave: string;
      vence_en: string;
      bloqueo_id: string | null;
    }>();
  const salida = { pausas: 0, plazos: 0 };
  if (!results.length) return salida;
  await asegurarCuentaRobot(db);
  const plazo = sqlFecha(new Date(ahora.getTime() + (await diasReemplazo(db)) * 86_400_000));
  for (const p of results) {
    const vence = p.vence_en > plazo ? p.vence_en : plazo;
    try {
      // La marca va primero y sin «OR IGNORE»: si otra vuelta ya lo hizo, la tanda entera no entra.
      await db.batch([
        db
          .prepare(
            'INSERT INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) VALUES (?, ?, ?, ?)',
          )
          .bind(`destrabe|${p.id}`, MARCA_DESTRABE, p.conductor_id, sqlFecha(ahora)),
        ...(p.bloqueo_id
          ? [
              db
                .prepare(
                  "UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ? WHERE id = ? AND levantado_en IS NULL",
                )
                .bind(ROBOT_ID, p.bloqueo_id),
            ]
          : []),
        // Sin `bloqueo_id`, el plazo nuevo vuelve a contar como el de cualquier pedido.
        db
          .prepare(
            'UPDATE pedidos_reemplazo SET vence_en = ?, bloqueo_id = NULL WHERE id = ? AND resuelto_en IS NULL',
          )
          .bind(vence, p.id),
        db
          .prepare(
            'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
          )
          .bind(
            ROBOT_ID,
            ACCION_DESTRABE,
            `conductor:${p.conductor_id}`,
            JSON.stringify({ clave: p.clave, venceEn: p.vence_en, pausa: Boolean(p.bloqueo_id) }),
            JSON.stringify({ clave: p.clave, venceEn: vence, pausa: false }),
          ),
      ]);
      if (p.bloqueo_id) salida.pausas += 1;
      else salida.plazos += 1;
    } catch (e) {
      console.error('destrabe: no se pudo con un pedido', p.id, String(e));
    }
  }
  return salida;
}

async function avisarUnaVez(
  env: Env,
  db: D1Database,
  corte: string,
  ahora: Date,
  avisar: typeof notificar,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT p.conductor_id AS id, p.clave,
              EXISTS (SELECT 1 FROM conductor_bloqueos b
                       WHERE b.id = p.bloqueo_id AND b.levantado_en IS NULL) AS suya,
              EXISTS (SELECT 1 FROM conductor_bloqueos b
                       WHERE b.conductor_id = p.conductor_id AND b.levantado_en IS NULL) AS pausa,
              EXISTS (SELECT 1 FROM auditoria_admin a
                       WHERE a.objeto = 'conductor:' || p.conductor_id AND a.accion = '${ACCION_DESTRABE}'
                         AND a.antes_json LIKE '%"pausa":true%') AS destrabado,
              EXISTS (SELECT 1 FROM avisos_vencimiento a
                       WHERE a.dias = ${MARCA_RECORDATORIO}
                         AND a.documento_id >= 'pedido|' || p.conductor_id || '|'
                         AND a.documento_id <= 'pedido|' || p.conductor_id || '|9'
                         AND a.enviado_en > datetime(?2, '-${DIAS_ENTRE_RECORDATORIOS} days')) AS recordado,
              COALESCE(z.zona_horaria, 'America/Caracas') AS zona_horaria
         FROM pedidos_reemplazo p CROSS JOIN usuarios u ON u.id = p.conductor_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${zonaRealSql()}
        WHERE p.resuelto_en IS NULL AND p.creado_en <= ?1
          AND u.rol = 'repartidor' AND u.es_prueba = 0 AND u.activo = 1
          AND NOT ${LO_PEDIDO_YA_LLEGO}
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.documento_id = 'destrabe-aviso|' || p.conductor_id
                             AND a.dias = ${MARCA_DESTRABE})
        ORDER BY p.creado_en LIMIT 1000`,
    )
    .bind(corte, sqlFecha(ahora))
    .all<{
      id: string;
      clave: string;
      suya: number;
      pausa: number;
      destrabado: number;
      recordado: number;
      zona_horaria: string;
    }>();
  const porPersona = new Map<
    string,
    { claves: string[]; enPausa: string[]; pausa: boolean; vuelve: boolean }
  >();
  for (const r of results) {
    if (!esDeDiaEn(r.zona_horaria, ahora)) continue;
    // El tope de siempre: a quien se le recordó hace menos de tres días le toca cuando se cumplan. Quien
    // vuelve a trabajar sí lo sabe hoy: es una noticia, no otra insistencia.
    const vuelve = Boolean(Number(r.destrabado)) && !Number(r.pausa);
    if (Number(r.recordado) && !vuelve) continue;
    const c = porPersona.get(r.id) ?? {
      claves: [],
      enPausa: [],
      pausa: Boolean(Number(r.pausa)),
      vuelve,
    };
    c.claves.push(r.clave);
    if (Number(r.suya)) c.enPausa.push(r.clave);
    porPersona.set(r.id, c);
  }
  let enviados = 0;
  for (const [id, c] of [...porPersona].slice(0, LOTE_DESTRABE)) {
    const hoy = ahora.toISOString().slice(0, 10);
    // Se aparta ANTES de avisar, junto con la marca del recordatorio: el siguiente cuenta desde hoy.
    const [aparto] = await db.batch([
      db
        .prepare(
          'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) VALUES (?, ?, ?, ?)',
        )
        .bind(`destrabe-aviso|${id}`, MARCA_DESTRABE, id, sqlFecha(ahora)),
      db
        .prepare(
          'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) VALUES (?, ?, ?, ?)',
        )
        .bind(`pedido|${id}|${hoy}`, MARCA_RECORDATORIO, id, sqlFecha(ahora)),
    ]);
    if (!aparto?.meta.changes) continue;
    // Tocarlo lleva a lo que lo tiene en pausa; si no hay pausa, a lo primero que se le pidió.
    const primera = c.enPausa[0] ?? c.claves[0] ?? '';
    try {
      await avisar(env, db, { id, app: 'repartidor' }, (i) => ({
        ...(c.vuelve
          ? textoVuelves(c.claves, i === 'en' ? 'en' : 'es')
          : textoLoPedido(c.claves, c.pausa, i === 'en' ? 'en' : 'es')),
        datos: datosDelPedido(primera),
      }));
      enviados += 1;
    } catch (e) {
      console.error('destrabe: no se pudo avisar al conductor', id, String(e));
      await db
        .prepare('DELETE FROM avisos_vencimiento WHERE documento_id = ? AND dias = ?')
        .bind(`destrabe-aviso|${id}`, MARCA_DESTRABE)
        .run()
        .catch(() => undefined);
    }
  }
  return enviados;
}

/** A quien se le quitó la pausa: que ya puede trabajar, qué falta todavía y dónde se manda. Puro. */
export function textoVuelves(claves: readonly string[], i: 'es' | 'en') {
  const que = nombresDeLoPedido(claves, i);
  return i === 'en'
    ? {
        titulo: 'You can work again',
        cuerpo: `We lifted the pause. We still need this from you: ${que}. Open Divoox Driver: it is the first thing on your home screen, with its button to send it.`,
      }
    : {
        titulo: 'Ya puedes volver a trabajar',
        cuerpo: `Te quitamos la pausa. Todavía nos falta esto: ${que}. Abre Divoox Driver: es lo primero que ves en el inicio, con su botón para mandarlo.`,
      };
}
