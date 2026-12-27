import { correosEquipo } from '../avisosEquipo';
import { enviarCorreo } from '../correo';
import type { Env } from '../env';
import { limpiarDato } from './fallos';

/**
 * C-CAMILA-AVISA-PROBLEMAS (27 dic 2026) — todos los países. Un problema que Camila anotaba solo salía en el
 * resumen de su día: si nadie lo miraba entonces, no volvía a aparecer. Ahora:
 * - avisa al equipo apenas queda anotado (y otra vez si alguien lo reporta después de cerrado);
 * - si ese correo no salió, la vuelta de cada hora lo vuelve a intentar;
 * - cada día repite TODOS los que siguen sin cerrar, con los días que llevan, hasta que alguien los cierre.
 * Varios a la vez van en un solo correo.
 */
export const LOTE_AVISO = 30;
/**
 * Avisos al momento en un día, como mucho. Pasado de ahí los nuevos esperan a la vuelta de la hora, que los junta
 * en un correo: nadie reportando en cadena se gasta el cupo de correos de los usuarios, y ninguno se pierde.
 */
export const TOPE_AVISOS_AL_MOMENTO_DIA = 20;

type Abierto = { id: string; codigo: string; titulo: string; reportes: number; dias: number };
const CAMPOS = `id, codigo, titulo, reportes, CAST(julianday('now') - julianday(primera_vez) AS INTEGER) AS dias`;
const linea = (f: Abierto) =>
  `${f.codigo}: ${f.reportes} persona(s)${f.dias > 0 ? `, hace ${f.dias} día(s)` : ''}. ${limpiarDato(f.titulo, 110)}`;

/** Lo manda a cada persona del equipo. Dice si a alguien le salió. */
async function alEquipo(env: Env, asunto: string, cuerpo: string[]) {
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  const texto = [
    ...cuerpo,
    '',
    'Ábrelos y ciérralos en «Fallos reportados»:',
    `${sitio}/panel/camila?view=fallos`,
  ].join('\n');
  const salidas = await Promise.all(
    (await correosEquipo(env, 'sistema')).map((para) =>
      enviarCorreo(env, {
        de: 'avisos',
        para,
        idioma: 'es',
        asunto,
        texto,
        prioridad: 'indispensable',
        tipo: 'problema anotado por Camila',
      }).then(
        (r) => r.ok,
        (e: unknown) => {
          console.error('camila: aviso de problemas', String(e));
          return false;
        },
      ),
    ),
  );
  return salidas.some(Boolean);
}

/** Lo que todavía no se le ha avisado al equipo. Se marca antes de enviar: dos vueltas no avisan dos veces. */
export async function avisarFallosNuevos(
  env: Env,
  db: D1Database,
  { alMomento = false } = {},
): Promise<number> {
  if (alMomento) {
    const hoy = await db
      .prepare(
        "SELECT COUNT(DISTINCT avisado_en) AS n FROM camila_fallos WHERE avisado_en >= date('now')",
      )
      .first<{ n: number }>();
    if (Number(hoy?.n ?? 0) >= TOPE_AVISOS_AL_MOMENTO_DIA) return 0;
  }
  const { results } = await db
    .prepare(
      `UPDATE camila_fallos SET avisado_en = datetime('now') WHERE id IN (
         SELECT id FROM camila_fallos WHERE estado = 'nuevo' AND reportes > 0 AND avisado_en IS NULL LIMIT ?)
       RETURNING ${CAMPOS}`,
    )
    .bind(LOTE_AVISO)
    .all<Abierto>();
  if (!results.length) return 0;
  const n = results.length;
  const salio = await alEquipo(
    env,
    n === 1 ? `Camila anotó un problema: ${results.at(0)?.codigo}` : `Camila anotó ${n} problemas`,
    ['Lo que contaron los usuarios:', '', ...results.map(linea)],
  );
  if (salio) return n;
  // No le salió a nadie: queda como sin avisar y lo intenta la vuelta de la hora siguiente.
  await db
    .prepare(
      'UPDATE camila_fallos SET avisado_en = NULL WHERE id IN (SELECT value FROM json_each(?))',
    )
    .bind(JSON.stringify(results.map((f) => f.id)))
    .run();
  return 0;
}

/** El recordatorio de cada día: todos los que nadie ha cerrado, no solo los de hoy. */
export async function recordarFallosAbiertos(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT ${CAMPOS} FROM camila_fallos WHERE estado = 'nuevo' AND reportes > 0
        ORDER BY reportes DESC, primera_vez LIMIT 200`,
    )
    .all<Abierto>();
  if (!results.length) return 0;
  const resto = results.length - LOTE_AVISO;
  await alEquipo(env, `Camila: ${results.length} problema(s) sin cerrar`, [
    `Siguen abiertos ${results.length} problema(s) que contaron los usuarios:`,
    '',
    ...results.slice(0, LOTE_AVISO).map(linea),
    ...(resto > 0 ? [`Y ${resto} más.`] : []),
  ]);
  return results.length;
}
