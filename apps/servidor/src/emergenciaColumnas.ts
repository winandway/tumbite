/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026) — todos los países. Las columnas nuevas de las emergencias
 * pueden tardar en llegar a una base (la migración corre aparte del código). Mientras tanto, la lista, la
 * alarma y las repeticiones se leen SIN ellas: nunca un error ni una pantalla vacía por eso.
 *
 * Las consultas usan los alias `e` (`emergencias_viaje`) e `i` (`incidentes_repartidor`), y donde una de
 * estas columnas se devuelve lleva su nombre escrito (`e.en_curso AS en_curso`).
 */
const NUEVAS =
  'ubicacion_en|en_curso|abrio_llamada|tomada_en|tomada_por|no_contesta_en|no_contesta_por';
const EN_VIAJE = new RegExp(`\\be\\.(${NUEVAS})\\b`, 'g');
const EN_REPARTIDOR = new RegExp(
  `\\bi\\.(${NUEVAS}|atendida_en|atendida_por|cierre|nota|toques|ultimo_toque_en)\\b`,
  'g',
);
// Sin `en_curso` no se puede saber si había algo en curso (2 = `EN_CURSO.noSeSupo`): se trata como que sí.
const sin = (_: string, columna: string) =>
  columna === 'en_curso' ? '2' : columna === 'toques' ? '1' : 'NULL';

export const sinColumnasNuevas = (sql: string) =>
  sql.replace(EN_VIAJE, sin).replace(EN_REPARTIDOR, sin);

/** Corre la consulta; si falla, otra vez sin las columnas nuevas. */
export async function conRespaldo<T>(
  que: string,
  sql: string,
  correr: (sql: string) => Promise<T>,
): Promise<T> {
  try {
    return await correr(sql);
  } catch (e) {
    console.error(`emergencia: ${que}; se intenta sin las columnas nuevas`, String(e));
    return correr(sinColumnasNuevas(sql));
  }
}
