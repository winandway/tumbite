import { aSql } from './reglas';

/**
 * C-CAMILA-AUDITOR: todo lo que el auditor escribe, en este único archivo y solo en sus tres tablas, con
 * el nombre de cada una escrito entero. Una prueba recorre la carpeta y lo exige.
 */
export type Fila = {
  id: string;
  persona_id: string;
  canal: string;
  tema: string;
  temas: string;
  estado: string;
  razon: string;
  evidencia: string;
  comprobable: number;
  contesto: string;
  inicio_en: string;
  fin_en: string;
  respuesta_en: string | null;
  ultimo_id: string;
  ultimo_en: string;
  revisar_hasta: string | null;
  reglas: number;
};
export const COLUMNAS = [
  'id',
  'persona_id',
  'canal',
  'tema',
  'temas',
  'estado',
  'razon',
  'evidencia',
  'comprobable',
  'contesto',
  'inicio_en',
  'fin_en',
  'respuesta_en',
  'ultimo_id',
  'ultimo_en',
  'revisar_hasta',
  'reglas',
] as const satisfies readonly (keyof Fila)[];
const valoresDe = (f: Fila) => {
  const todos = new Map<string, unknown>(Object.entries(f));
  return COLUMNAS.map((c) => todos.get(c) ?? null);
};
export const iguales = (a: Fila, b: Fila) =>
  JSON.stringify(valoresDe(a)) === JSON.stringify(valoresDe(b));

/** `estado_en` guarda cuándo pasó de un estado a otro; el primer estado la deja vacía. */
export function guardarAsunto(db: D1Database, f: Fila, ahora: number) {
  const cambia = COLUMNAS.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
  return db
    .prepare(
      `INSERT INTO auditor_asuntos (${COLUMNAS.join(', ')}, cambiado_en)
       VALUES (${COLUMNAS.map(() => '?').join(', ')}, ?)
       ON CONFLICT(id) DO UPDATE SET ${cambia.join(', ')}, cambiado_en = excluded.cambiado_en,
         estado_en = CASE WHEN estado <> excluded.estado THEN excluded.cambiado_en ELSE estado_en END`,
    )
    .bind(...valoresDe(f), aSql(ahora));
}

/** El historial solo crece: cada cambio de estado, con su razón, su evidencia y sus reglas. */
export const anotarCambio = (db: D1Database, f: Fila, antes: string, ahora: number) =>
  db
    .prepare(
      `INSERT INTO auditor_historial (asunto_id, en, antes, estado, razon, evidencia, reglas)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    )
    .bind(f.id, aSql(ahora), antes, f.estado, f.razon, f.evidencia, f.reglas);

/** El asunto se va a la ficha donde está hoy su mensaje. */
export const pasarAFicha = (db: D1Database, id: string, persona: string) =>
  db.prepare('UPDATE auditor_asuntos SET persona_id = ?2 WHERE id = ?1').bind(id, persona);

export const quitarAsunto = (db: D1Database, id: string) =>
  db.prepare('DELETE FROM auditor_asuntos WHERE id = ?1').bind(id);

export const quitarHistorial = (db: D1Database, id: string) =>
  db.prepare('DELETE FROM auditor_historial WHERE asunto_id = ?1').bind(id);

/** Sus mensajes no están en esta base: se queda como estaba y se deja de mirar hasta que haya otro suyo. */
export const dejarDeMirar = (db: D1Database, id: string) =>
  db.prepare('UPDATE auditor_asuntos SET revisar_hasta = NULL WHERE id = ?1').bind(id);

/**
 * Hasta qué mensaje leyó. Se escribe una sola vez, al final, cuando TODO el tramo leído quedó guardado:
 * si la vuelta se corta antes, la siguiente vuelve a leer el mismo tramo y no pierde a nadie. `primera_en` es
 * la hora de la primera vuelta en esta base, y no cambia.
 */
export const guardarAvance = (
  db: D1Database,
  ultimo: { id: string; r: number; creado_en: string },
  ahora: number,
) =>
  db
    .prepare(
      `INSERT INTO auditor_avance (id, ultimo_id, ultimo_en, ultimo_r, en, primera_en)
       VALUES (1, ?1, ?2, ?3, ?4, ?4)
       ON CONFLICT(id) DO UPDATE SET ultimo_id = excluded.ultimo_id, ultimo_en = excluded.ultimo_en,
         ultimo_r = excluded.ultimo_r, en = excluded.en,
         primera_en = COALESCE(primera_en, excluded.primera_en)`,
    )
    .bind(ultimo.id, ultimo.creado_en, ultimo.r, aSql(ahora));
