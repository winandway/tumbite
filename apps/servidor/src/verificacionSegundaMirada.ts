import type { Env } from './env';
import { guardarError } from './errores';
import { ROBOT_ID } from './rutas/kycBandeja';
import { frenoParaPreguntar, mirarCaraOtraVez } from './verificacionIa';

/**
 * C-SEGUNDA-MIRADA (23 dic 2026, Richard por Gerencia: la verificación deja demasiado trabajo a una
 * persona) — todos los países.
 *
 * Medido en producción: en 14 días hubo 105 caras «dudoso» y el equipo aprobó 102. Cuando la primera
 * comparación sale «dudoso» y TODO lo demás está en verde, el robot (`robotIdentidad.ts`) pide aquí una
 * segunda, con otra pregunta y el mismo proveedor, modelo y tope de gasto del día.
 *
 * - Tres estados: `apagado`, `observar` (nace así: mira, guarda y NO aprueba) y `activo` (lo firma solo
 *   el dueño). Un valor desconocido se lee como `observar`, nunca como `activo`.
 * - Una sola por par de fotos (cara y documento): esa es la llave de la tabla y se aparta ANTES de leer
 *   y preguntar. Si falla el lector o no se pueden leer las fotos, no se insiste: la decide una persona.
 * - Un fallo suyo se registra y no sale de aquí: el robot sigue con lo demás de ese conductor.
 * - Sin el «sí» GUARDADO del conductor sus fotos no salen (más estricto que la primera comparación).
 * - Nunca rechaza ni levanta una cara «distinta».
 */
export const MODOS_SEGUNDA = ['apagado', 'observar', 'activo'] as const;
export type ModoSegunda = (typeof MODOS_SEGUNDA)[number];
export const leerModoSegunda = (v: unknown): ModoSegunda =>
  MODOS_SEGUNDA.find((m) => m === v) ?? 'observar';

/** Cómo queda en el registro del robot una aprobación que salió de la segunda mirada. */
export const SEGUNDA = 'segunda_mirada';
/** Cuántas hace una vuelta (cada una puede tardar hasta 15 segundos). */
export const SEGUNDAS_POR_VUELTA = 3;
/** Los días que mira el resumen del panel. */
export const DIAS_RESUMEN_SEGUNDA = 30;

export type SegundaVigente = { resultado: string; confianza: number | null; color: string };

/**
 * La segunda mirada de las fotos VIGENTES (JSON o null), para una fila `vc` de verificacion_caras. La de
 * una foto ya cambiada no sale: no puede aprobar una cara que nadie miró.
 */
export const sqlSegundaVigente = (vc: string) =>
  `(SELECT json_object('resultado', s.resultado, 'confianza', s.confianza, 'color', s.color)
      FROM verificacion_segunda_mirada s
      JOIN verificacion_fotos sc ON sc.id = s.cara_id AND sc.estado = 'vigente'
      JOIN verificacion_fotos sd ON sd.id = s.doc_id AND sd.estado = 'vigente'
     WHERE s.conductor_id = ${vc}.conductor_id AND s.creado_en >= ${vc}.comparado_en
     ORDER BY s.creado_en DESC LIMIT 1)`;

/**
 * Las dos fotos que toca mirar: las vigentes, las mismas de la identidad por decidir, con la primera
 * comparación hecha sobre ellas y en «dudoso», con el «sí» del conductor guardado y sin segunda mirada.
 */
const SQL_POR_MIRAR = `SELECT c.id AS caraId, c.clave AS cara, d.id AS docId, d.clave AS doc, vc.confianza
   FROM verificacion_caras vc
   JOIN kyc k ON k.usuario_id = vc.conductor_id AND k.estado = 'pendiente'
   JOIN verificacion_permiso_ia p ON p.conductor_id = vc.conductor_id AND p.acepto = 1
   JOIN verificacion_fotos c ON c.conductor_id = vc.conductor_id AND c.paso = 'cara'
    AND c.estado = 'vigente' AND c.clave = k.selfie AND c.creado_en <= vc.comparado_en
   JOIN verificacion_fotos d ON d.conductor_id = vc.conductor_id AND d.paso = 'doc_frente'
    AND d.estado = 'vigente' AND d.clave = k.doc_frente AND d.creado_en <= vc.comparado_en
  WHERE vc.conductor_id = ? AND vc.resultado = 'dudoso'
    AND NOT EXISTS (SELECT 1 FROM verificacion_segunda_mirada s
                     WHERE s.conductor_id = vc.conductor_id AND s.cara_id = c.id AND s.doc_id = d.id)
  LIMIT 1`;

async function leerFoto(env: Env, clave: string) {
  const obj = await env.BUCKET?.get(clave);
  if (!obj) throw new Error('segunda mirada: la foto guardada no está en el almacén');
  return {
    bytes: new Uint8Array(await obj.arrayBuffer()),
    mime: obj.httpMetadata?.contentType ?? 'image/jpeg',
  };
}

/**
 * Hace la segunda mirada de UN conductor y la guarda. Devuelve false si no tocaba o no se pudo. Nunca
 * lanza: un fallo suyo no le quita al conductor nada de lo que el robot ya hacía por él.
 */
export async function hacerSegundaMirada(
  env: Env,
  db: D1Database,
  conductorId: string,
): Promise<boolean> {
  try {
    return await mirarYGuardar(env, db, conductorId);
  } catch (e) {
    console.error('segunda mirada: no se pudo hacer', conductorId, String(e));
    await guardarError(db, 'TAREA', 'verificacion:segunda-mirada', e, conductorId).catch(
      (x: unknown) => console.error('segunda mirada: tampoco se pudo guardar el error', String(x)),
    );
    return false;
  }
}

async function mirarYGuardar(env: Env, db: D1Database, conductorId: string): Promise<boolean> {
  const f = await db.prepare(SQL_POR_MIRAR).bind(conductorId).first<{
    caraId: string;
    cara: string;
    docId: string;
    doc: string;
    confianza: number | null;
  }>();
  // Sin llave o con el tope del día lleno no se aparta nada: su única mirada queda para después.
  if (!f || (await frenoParaPreguntar(env, db))) return false;
  // Se aparta antes de leer y preguntar: dos vueltas a la vez no miran (ni pagan) dos veces lo mismo, y
  // una foto que no se puede leer queda como «sin_ia» en vez de intentarse en cada vuelta.
  const apartada = await db
    .prepare(
      `INSERT OR IGNORE INTO verificacion_segunda_mirada (conductor_id, cara_id, doc_id, primera_confianza)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(conductorId, f.caraId, f.docId, f.confianza)
    .run();
  if (!apartada.meta.changes) return false;
  const [cara, documento] = await Promise.all([leerFoto(env, f.cara), leerFoto(env, f.doc)]);
  const r = await mirarCaraOtraVez(env, db, { cara, documento });
  await db
    .prepare(
      `UPDATE verificacion_segunda_mirada SET resultado = ?, confianza = ?, color = ?, microdolares = ?
        WHERE conductor_id = ? AND cara_id = ? AND doc_id = ?`,
    )
    .bind(r.resultado, r.confianza, r.color, r.micro, conductorId, f.caraId, f.docId)
    .run();
  return true;
}

type Cruce = {
  total: number;
  equipoAprobo: number;
  equipoRechazo: number;
  otraFoto: number;
  aproboSola: number;
  sinDecidir: number;
};
const cruceVacio = (): Cruce => ({
  total: 0,
  equipoAprobo: 0,
  equipoRechazo: 0,
  otraFoto: 0,
  aproboSola: 0,
  sinDecidir: 0,
});
const DESTINO = {
  aprobo: 'equipoAprobo',
  rechazo: 'equipoRechazo',
  otra: 'otraFoto',
  sola: 'aproboSola',
  espera: 'sinDecidir',
} as const;

/** Lo que pasó con esas dos fotos: lo que decidió una persona, el robot, o nadie todavía. */
const QUE_PASO = `CASE
    WHEN c.decision = 'rechazado' OR d.decision = 'rechazado' THEN 'rechazo'
    WHEN c.decision = 'aprobado' AND d.decision = 'aprobado'
      THEN CASE WHEN c.decidido_por = '${ROBOT_ID}' THEN 'sola' ELSE 'aprobo' END
    WHEN c.motivo != '' OR d.motivo != '' THEN 'otra'
    ELSE 'espera' END`;
const DESDE_SEGUNDAS = `FROM verificacion_segunda_mirada s
   JOIN usuarios u ON u.id = s.conductor_id AND COALESCE(u.es_prueba, 0) = 0
   LEFT JOIN verificacion_fotos c ON c.id = s.cara_id
   LEFT JOIN verificacion_fotos d ON d.id = s.doc_id
  WHERE s.creado_en > datetime('now', '-${DIAS_RESUMEN_SEGUNDA} days')`;

/**
 * El resumen para decidir con datos: de las que habría aprobado, cuántas aprobó y cuántas rechazó el
 * equipo; y lo mismo con las que no. Sin cuentas de prueba. Solo lee.
 */
export async function resumenSegundaMirada(db: D1Database, modo: ModoSegunda) {
  const [grupos, rechazadas] = await Promise.all([
    db
      .prepare(
        `SELECT s.color = 'verde' AS habria, s.resultado = 'sin_ia' AS muda, ${QUE_PASO} AS paso,
                COUNT(*) AS n, SUM(s.microdolares) AS micro
           ${DESDE_SEGUNDAS} GROUP BY 1, 2, 3`,
      )
      .all<{
        habria: number;
        muda: number;
        paso: keyof typeof DESTINO;
        n: number;
        micro: number;
      }>(),
    // Las que importan para encenderla: habría aprobado y el equipo rechazó.
    db
      .prepare(
        `SELECT s.conductor_id AS id, u.nombre, s.creado_en AS mirada
           ${DESDE_SEGUNDAS} AND s.color = 'verde' AND ${QUE_PASO} = 'rechazo'
          ORDER BY s.creado_en DESC LIMIT 10`,
      )
      .all<{ id: string; nombre: string; mirada: string }>(),
  ]);
  const habriaAprobado = cruceVacio();
  const noHabriaAprobado = cruceVacio();
  let miradas = 0;
  let sinRespuesta = 0;
  let micro = 0;
  for (const g of grupos.results) {
    const n = Number(g.n);
    const cruce = Number(g.habria) ? habriaAprobado : noHabriaAprobado;
    cruce.total += n;
    cruce[DESTINO[g.paso]] += n;
    miradas += n;
    micro += Number(g.micro);
    if (Number(g.muda)) sinRespuesta += n;
  }
  return {
    modo,
    dias: DIAS_RESUMEN_SEGUNDA,
    miradas,
    habriaAprobado,
    noHabriaAprobado,
    sinRespuesta,
    /** Millonésimas de dólar por mirada, medido (null si todavía no hay ninguna). */
    costoPorMiradaMicro: miradas ? Math.round(micro / miradas) : null,
    rechazadas: rechazadas.results,
  };
}
