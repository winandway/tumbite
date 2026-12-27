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
import { APRUEBAN_SIN_MIRAR, abrirPedido, datosDelPedido, diasReemplazo } from './pedidosReemplazo';
import { dondeSeVe } from './pedidoSeSube';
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

/** Lo que todavía le toca al destrabe (`?1` = la fecha de la primera vuelta). */
const POR_DESTRABAR = `FROM pedidos_reemplazo p LEFT JOIN conductor_bloqueos b ON b.id = p.bloqueo_id
        WHERE p.resuelto_en IS NULL AND p.creado_en <= ?1 AND p.bloquear_ya = 0
          AND p.clave NOT IN ('cedula', 'cara', 'licencia')
          AND COALESCE(p.creado_por, '') NOT IN (${SIN_MIRAR_SQL})
          AND (p.bloqueo_id IS NULL OR b.levantado_en IS NULL)
          AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a
                           WHERE a.documento_id = 'destrabe|' || p.id AND a.dias = ${MARCA_DESTRABE})`;

async function darOtraOportunidad(db: D1Database, corte: string, ahora: Date) {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.conductor_id, p.clave, p.vence_en, p.bloqueo_id
         ${POR_DESTRABAR}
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
      // La marca va primero y sin «OR IGNORE»: si otra vuelta ya lo hizo, la tanda entera no entra. Y
      // todo exige que el pedido siga como se leyó: si entretanto lo pausaron o llegó la foto, no se
      // toca nada y la vuelta siguiente lo mira de nuevo.
      const igual =
        'EXISTS (SELECT 1 FROM pedidos_reemplazo WHERE id = ? AND resuelto_en IS NULL AND bloqueo_id IS ?)';
      const [marca] = await db.batch([
        db
          .prepare(
            `INSERT INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) SELECT ?, ?, ?, ? WHERE ${igual}`,
          )
          .bind(
            `destrabe|${p.id}`,
            MARCA_DESTRABE,
            p.conductor_id,
            sqlFecha(ahora),
            p.id,
            p.bloqueo_id,
          ),
        ...(p.bloqueo_id
          ? [
              db
                .prepare(
                  `UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ? WHERE id = ? AND levantado_en IS NULL AND ${igual}`,
                )
                .bind(ROBOT_ID, p.bloqueo_id, p.id, p.bloqueo_id),
            ]
          : []),
        db
          .prepare(
            `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) SELECT ?, ?, ?, ?, ? WHERE ${igual}`,
          )
          .bind(
            ROBOT_ID,
            ACCION_DESTRABE,
            `conductor:${p.conductor_id}`,
            JSON.stringify({ clave: p.clave, venceEn: p.vence_en, pausa: Boolean(p.bloqueo_id) }),
            JSON.stringify({ clave: p.clave, venceEn: vence, pausa: false }),
            p.id,
            p.bloqueo_id,
          ),
        // De último: suelta la pausa del pedido, y el plazo nuevo cuenta como el de cualquiera.
        db
          .prepare(
            'UPDATE pedidos_reemplazo SET vence_en = ?, bloqueo_id = NULL WHERE id = ? AND resuelto_en IS NULL AND bloqueo_id IS ?',
          )
          .bind(vence, p.id, p.bloqueo_id),
      ]);
      if (!marca?.meta.changes) continue;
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
  // A quien todavía le toca que le quiten la pausa (no cupo en el lote, o falló) no se le dice que sigue
  // en pausa: su aviso, que es uno solo, sale cuando ya se la quitaron.
  const { results: faltan } = await db
    .prepare(`SELECT DISTINCT p.conductor_id AS id ${POR_DESTRABAR}`)
    .bind(corte)
    .all<{ id: string }>();
  const todavia = new Set(faltan.map((x) => x.id));
  const porPersona = new Map<
    string,
    { claves: string[]; enPausa: string[]; pausa: boolean; vuelve: boolean }
  >();
  for (const r of results) {
    if (todavia.has(r.id) || !esDeDiaEn(r.zona_horaria, ahora)) continue;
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
  const hoy = ahora.toISOString().slice(0, 10);
  for (const [id, c] of porPersona) {
    if (enviados >= LOTE_DESTRABE) break;
    // Solo se le nombra lo que puede mandar. Sin un vehículo que acepte documentos no hay dónde: no se
    // le avisa ni queda marcado (le llega cuando tenga uno).
    const { enInicio, sinDonde } = await dondeSeVe(db, id, c.claves);
    const claves = c.claves.filter((x) => !sinDonde.includes(x));
    if (!claves.length) continue;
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
    const primera = c.enPausa.find((x) => claves.includes(x)) ?? claves[0] ?? '';
    try {
      await avisar(env, db, { id, app: 'repartidor' }, (i) => ({
        ...(c.vuelve
          ? textoVuelves(claves, enInicio.length === claves.length, i === 'en' ? 'en' : 'es')
          : textoLoPedido(claves, c.pausa, i === 'en' ? 'en' : 'es')),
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

/**
 * A quien se le quitó la pausa: que ya puede trabajar, qué falta todavía y dónde se manda. El botón del
 * inicio solo se promete si todo lo que falta sale ahí. Puro.
 */
export function textoVuelves(claves: readonly string[], enInicio: boolean, i: 'es' | 'en') {
  const que = nombresDeLoPedido(claves, i);
  if (i === 'en')
    return {
      titulo: 'You can work again',
      cuerpo: `We lifted the pause. We still need this from you: ${que}. Open Divoox Driver ${
        enInicio
          ? 'and you’ll see it on your home screen, with its button to send it.'
          : 'and send it from your account.'
      }`,
    };
  return {
    titulo: 'Ya puedes volver a trabajar',
    cuerpo: `Te quitamos la pausa. Todavía nos falta esto: ${que}. Abre Divoox Driver ${
      enInicio ? 'y lo ves en el inicio, con su botón para mandarlo.' : 'y mándalo desde tu cuenta.'
    }`,
  };
}

/** Cuántos pedidos repone el reloj por vuelta (cada uno, el pedido y su auditoría). */
export const LOTE_REPONER = 25;
export const PRESUPUESTO_REPONER = LOTE_REPONER * 2;
export const ACCION_REPONER = 'kyc.pedido_repuesto';

/**
 * Las fotos «por repetir» sin pedido abierto y sin nada que haya llegado después de pedirlas. Una vez por
 * foto: si el pedido que abrió el reloj se cierra sin foto nueva, no lo vuelve a abrir cada hora.
 *
 * Cada parte se arma UNA vez (MATERIALIZED): la fecha en que se pidió se usa ocho veces más abajo y, sin
 * eso, la base la recalculaba cada vez, con todos los pedidos y la auditoría (117.050 filas con 112 fotos
 * por repetir; así, 15.096).
 * El JSON de la auditoría se lee solo en las filas de su acción: un texto vacío en otra tumbaría todo.
 */
export const REPETIR_SIN_PEDIDO_SQL = (soloFotos = '') => `WITH f AS MATERIALIZED (
         SELECT id, conductor_id, motivo, paso, creado_en,
                CASE paso WHEN 'doc_frente' THEN 'cedula' WHEN 'licencia_frente' THEN 'licencia' ELSE paso END AS clave
           FROM verificacion_fotos
          WHERE estado = 'repetir' AND paso IN ('doc_frente', 'cara', 'licencia_frente', 'seguro')${soloFotos}),
       ult AS MATERIALIZED (
         SELECT conductor_id, clave, MAX(creado_en) AS en, MAX(resuelto_en IS NULL) AS abierto
           FROM pedidos_reemplazo WHERE conductor_id IN (SELECT conductor_id FROM f) GROUP BY conductor_id, clave),
       aud AS MATERIALIZED (
         SELECT f.id AS foto,
                MAX(CASE WHEN a.accion = 'verificacion.pedir_foto'
                      THEN CASE WHEN json_extract(a.despues_json, '$.paso') = f.paso THEN a.creado_en END END) AS en,
                MAX(CASE WHEN a.accion = '${ACCION_REPONER}'
                      THEN json_extract(a.despues_json, '$.foto') = f.id ELSE 0 END) AS repuesto
           FROM f CROSS JOIN auditoria_admin a ON a.objeto = 'conductor:' || f.conductor_id GROUP BY f.id),
       p AS MATERIALIZED (
         SELECT f.id AS foto, f.conductor_id, f.motivo, f.clave, COALESCE(ult.en, aud.en, f.creado_en) AS creado_en
           FROM f LEFT JOIN ult ON ult.conductor_id = f.conductor_id AND ult.clave = f.clave
           LEFT JOIN aud ON aud.foto = f.id
          WHERE COALESCE(ult.abierto, 0) = 0 AND COALESCE(aud.repuesto, 0) = 0)
       SELECT p.conductor_id, p.clave, p.motivo, p.foto, p.creado_en AS pedido_en
         FROM p CROSS JOIN usuarios u ON u.id = p.conductor_id AND u.activo = 1
        WHERE NOT ${LO_PEDIDO_YA_LLEGO}
          AND (p.clave IN ('cedula', 'cara') OR EXISTS (SELECT 1 FROM vehiculos v
                WHERE v.conductor_id = p.conductor_id AND v.tipo IN ('moto', 'carro')
                  AND v.estado NOT IN ('retirado', 'suspendido')))
        GROUP BY p.conductor_id, p.clave`;

/**
 * C-REPETIR-CON-PEDIDO (27 dic 2026, Gerencia) — todos los países. La foto que está «por repetir» sin un
 * pedido abierto, y sin que haya llegado nada después de pedirla: se le abre su pedido. Sin él no hay
 * tarjeta del vehículo ni recordatorio, y nadie se entera de que falta. Va a nombre del robot: no pausa a
 * nadie, ni al vencer. No avisa en el momento; a los dos días sale el recordatorio de siempre.
 * El reverso no cuenta (acompaña al frente), ni la licencia o el seguro de quien no tiene moto ni carro.
 */
export async function reponerPedidos(db: D1Database): Promise<number> {
  // Primero, qué fotos están por repetir: casi siempre pocas o ninguna. Lo demás se pregunta solo por ellas.
  const fotos = await db
    .prepare(
      "SELECT id FROM verificacion_fotos WHERE estado = 'repetir' AND paso IN ('doc_frente', 'cara', 'licencia_frente', 'seguro')",
    )
    .all<{ id: string }>();
  if (!fotos.results.length) return 0;
  const { results } = await db
    .prepare(
      `${REPETIR_SIN_PEDIDO_SQL(' AND id IN (SELECT value FROM json_each(?1))')} LIMIT ${LOTE_REPONER}`,
    )
    .bind(JSON.stringify(fotos.results.map((f) => f.id)))
    .all<{ conductor_id: string; clave: string; motivo: string; foto: string }>();
  if (!results.length) return 0;
  await asegurarCuentaRobot(db);
  for (const r of results) {
    await abrirPedido(db, {
      conductorId: r.conductor_id,
      clave: r.clave,
      motivo: r.motivo,
      bloquear: false,
      actorId: ROBOT_ID,
    });
    await db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, '{}', ?)",
      )
      .bind(
        ROBOT_ID,
        ACCION_REPONER,
        `conductor:${r.conductor_id}`,
        JSON.stringify({ clave: r.clave, foto: r.foto }),
      )
      .run();
  }
  return results.length;
}
