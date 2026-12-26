import { nuevoId } from '../cripto';
import { UMBRAL_REPETIDO, frasesLimpias, puntos, sinDatosPersonales } from '../camila/problemas';
import { normalizar } from '../camila/conocimiento';
import { ErrorDatos } from '../validar';
import type { Aprendido } from './casos';
import type { TipoCaso } from './publico';

/**
 * C-CASOS-SOPORTE-APRENDE (25 dic 2026, Richard) — todos los países, cada uno por separado. Cada caso
 * cerrado deja problema, causa, solución y el correo que funcionó. Va montado sobre el motor de
 * C-CAMILA-PROBLEMAS (sus frases, su puntaje `puntos`, su filtro de datos personales y su umbral de
 * tres), en tabla propia: es solo para gerencias y sí trata recargas, retiros y verificación, que para
 * clientes y conductores Camila nunca aprende.
 * - Lo guardado no lleva datos de nadie: pasa por `sinDatosPersonales` (nombres, celulares, placas,
 *   direcciones y montos salen tapados). Los datos reales los pone la consulta del momento.
 * - Quien cierra el caso es el equipo: su solución queda aprobada. El equipo puede corregirla (queda
 *   como regla nueva) o apagarla.
 * - A la tercera vez del mismo problema, sube solo a la fila para arreglarlo de raíz.
 */
export type SolucionAprendida = {
  id: string;
  tema: string;
  pais: string;
  tipo: string;
  frases: string;
  problema: string;
  causa: string;
  solucion: string;
  correo: string;
  veces: number;
  estado: 'aprobada' | 'apagada';
  usos: number;
  subio_en: string | null;
  arreglado_en: string | null;
  ultima_vez: string;
};

const COLUMNAS =
  'id, tema, pais, tipo, frases, problema, causa, solucion, correo, veces, estado, usos, subio_en, arreglado_en, ultima_vez';

/** «Recarga con monto distinto» → «recarga-con-monto-distinto». */
export const temaLimpio = (t: string) =>
  normalizar(t)
    .replace(/ñ/g, 'n')
    .split(/[\s-]+/)
    .filter((p) => p && !/\d/.test(p))
    .slice(0, 6)
    .join('-')
    .slice(0, 48);

const general = (t: string, nombres: string[], max: number) => sinDatosPersonales(t, max, nombres);

const VACIAS = new Set(
  'el la los las un una unos unas de del al a en y o que con por para se su sus lo le es no si ya mas pero como cuando the a an of to in and or is it'.split(
    ' ',
  ),
);

/** Frases del problema sacadas de su texto, por si quien cierra no dio ninguna. */
function frasesDelTexto(texto: string) {
  const palabras = normalizar(texto)
    .split(' ')
    .filter((p) => p.length > 2 && !VACIAS.has(p) && !/\d/.test(p));
  const pares: string[] = [];
  for (let i = 0; i + 1 < palabras.length && pares.length < 8; i++)
    pares.push(`${palabras.at(i) ?? ''} ${palabras.at(i + 1) ?? ''}`);
  return pares;
}

export type CierreAprendido = {
  casoId: string;
  pais: string;
  tipo: TipoCaso;
  tema: string;
  frases?: string;
  aprendido: Aprendido;
  correo: string;
  nombres: string[];
  quien: string;
};

/**
 * Guarda lo aprendido de un caso que se cierra y lo cuenta en su grupo. Devuelve el grupo y si con
 * este caso el problema acaba de subir a la fila (tercera vez).
 */
export async function aprenderDeCierre(db: D1Database, d: CierreAprendido) {
  const tema = temaLimpio(d.tema);
  const pais = d.pais.toUpperCase().slice(0, 2);
  if (!tema || !pais) return null;
  const problema = general(d.aprendido.problema, d.nombres, 400);
  const causa = general(d.aprendido.causa, d.nombres, 600);
  const solucion = general(d.aprendido.solucion, d.nombres, 900);
  const frases = [
    ...new Set([
      ...frasesLimpias(d.frases ?? '', d.nombres),
      ...frasesLimpias(frasesDelTexto(problema)),
    ]),
  ]
    .slice(0, 24)
    .join(',')
    .slice(0, 500);
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO casos_soporte_soluciones (id, tema, pais, tipo, frases, problema, causa, solucion, correo, veces, corregido_por)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, ?10)
       ON CONFLICT(tema, pais) DO UPDATE SET
         veces = veces + 1, ultima_vez = datetime('now'),
         -- Las frases se suman. Lo que el equipo corrigió a mano (la regla) no lo pisa un caso más.
         frases = substr(frases || CASE WHEN frases = '' THEN '' ELSE ',' END || excluded.frases, 1, 900),
         correo = excluded.correo,
         problema = CASE WHEN corregido_por LIKE 'regla:%' THEN problema ELSE excluded.problema END,
         causa = CASE WHEN corregido_por LIKE 'regla:%' THEN causa ELSE excluded.causa END,
         solucion = CASE WHEN corregido_por LIKE 'regla:%' THEN solucion ELSE excluded.solucion END,
         -- Volvió a pasar después de darse por arreglado: vuelve a contar para la fila.
         arreglado_en = NULL`,
    )
    .bind(
      id,
      tema,
      pais,
      d.tipo,
      frases,
      problema,
      causa,
      solucion,
      general(d.correo, d.nombres, 1800),
      d.quien,
    )
    .run();
  const grupo = await db
    .prepare(`SELECT ${COLUMNAS} FROM casos_soporte_soluciones WHERE tema = ? AND pais = ?`)
    .bind(tema, pais)
    .first<SolucionAprendida>();
  if (!grupo) return null;
  await db
    .prepare('UPDATE casos_soporte SET problema_id = ? WHERE id = ?')
    .bind(grupo.id, d.casoId)
    .run();
  let subio = false;
  if (grupo.veces >= UMBRAL_REPETIDO && !grupo.subio_en) {
    const r = await db
      .prepare(
        "UPDATE casos_soporte_soluciones SET subio_en = datetime('now') WHERE id = ? AND subio_en IS NULL",
      )
      .bind(grupo.id)
      .run();
    subio = (r.meta.changes ?? 0) > 0;
  }
  return { grupo, subio };
}

/**
 * Las soluciones aprendidas que más se parecen a un texto: como mucho tres, de SU país, con el mismo
 * puntaje que usa Camila (mínimo tres puntos).
 */
export async function solucionesParecidas(
  db: D1Database,
  texto: string,
  pais: string,
  max = 3,
): Promise<(SolucionAprendida & { puntos: number })[]> {
  const p = pais.toUpperCase().slice(0, 2);
  if (!p || texto.trim().length < 6) return [];
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM casos_soporte_soluciones INDEXED BY casos_soporte_soluciones_vivas
        WHERE estado = 'aprobada' AND pais = ? LIMIT 200`,
    )
    .bind(p)
    .all<SolucionAprendida>();
  return results
    .map((r) => ({ ...r, puntos: puntos(texto, r.frases) }))
    .filter((r) => r.puntos >= 3)
    .sort((a, b) => b.puntos - a.puntos || b.veces - a.veces)
    .slice(0, max);
}

/** Un caso igual a uno resuelto: la única solución que encaja claramente, o null si hay empate. */
export async function solucionIgual(db: D1Database, texto: string, pais: string) {
  const [mejor, segunda] = await solucionesParecidas(db, texto, pais, 2);
  return mejor && mejor.puntos > (segunda?.puntos ?? 0) ? mejor : null;
}

export const contarUso = (db: D1Database, id: string) =>
  db.prepare('UPDATE casos_soporte_soluciones SET usos = usos + 1 WHERE id = ?').bind(id).run();

/**
 * La corrección del equipo a una respuesta: queda como REGLA nueva de ese problema. Un caso cerrado
 * después ya no la pisa.
 */
export async function corregirSolucion(
  db: D1Database,
  id: string,
  d: { solucion?: string; causa?: string; frases?: string; quien: string },
) {
  const solucion = d.solucion ? general(d.solucion, [], 900) : '';
  const causa = d.causa ? general(d.causa, [], 600) : '';
  const frases = frasesLimpias(d.frases ?? '').join(',');
  if (!solucion && !causa && !frases) throw new ErrorDatos('Falta qué corregir.');
  const r = await db
    .prepare(
      `UPDATE casos_soporte_soluciones SET
          solucion = CASE WHEN ?1 <> '' THEN ?1 ELSE solucion END,
          causa = CASE WHEN ?2 <> '' THEN ?2 ELSE causa END,
          frases = CASE WHEN ?3 <> '' THEN substr(frases || ',' || ?3, 1, 900) ELSE frases END,
          estado = 'aprobada', corregido_por = ?4 WHERE id = ?5`,
    )
    .bind(solucion, causa, frases, `regla:${d.quien}`, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('No encontramos esa solución.', undefined, 404);
}

/** El equipo apaga una solución (Camila deja de usarla) o da un problema por arreglado de raíz. */
export async function marcarSolucion(
  db: D1Database,
  id: string,
  accion: 'apagar' | 'encender' | 'arreglado',
  quien: string,
) {
  const sql =
    accion === 'arreglado'
      ? "UPDATE casos_soporte_soluciones SET arreglado_en = datetime('now'), corregido_por = ?1 WHERE id = ?2"
      : `UPDATE casos_soporte_soluciones SET estado = '${accion === 'apagar' ? 'apagada' : 'aprobada'}', corregido_por = ?1 WHERE id = ?2`;
  const r = await db.prepare(sql).bind(`regla:${quien}`, id).run();
  if (!r.meta.changes) throw new ErrorDatos('No encontramos esa solución.', undefined, 404);
}

/** Lo aprendido, con lo que subió a la fila primero (lo repetido que sigue sin arreglarse de raíz). */
export async function listaDeSoluciones(db: D1Database, max = 100) {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM casos_soporte_soluciones
        ORDER BY (subio_en IS NOT NULL AND arreglado_en IS NULL) DESC, veces DESC, ultima_vez DESC LIMIT ?`,
    )
    .bind(max)
    .all<SolucionAprendida>();
  return results.map((s) => ({ ...s, enFila: Boolean(s.subio_en && !s.arreglado_en) }));
}

export async function solucionPorId(db: D1Database, ref: string) {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM casos_soporte_soluciones WHERE id = ?1 OR tema = ?1 LIMIT 1`)
    .bind(ref.trim())
    .first<SolucionAprendida>();
}
