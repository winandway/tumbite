import { z } from 'zod';
import type { Env } from './env';
import { topeCatalogoMicro } from './rutas/catalogoFoto';
import { costoMicroVerificacion, llamarModeloIa } from './verificacionIa';

/**
 * C-INGLES-SOLO (14 dic 2026, orden de Richard por Gerencia) — todos los países.
 * El dueño escribe su menú en su idioma: solo el nombre, el precio (y la foto) son suyos. El nombre,
 * la descripción y la categoría en inglés los pone el servidor después de guardar, con el modelo de
 * texto barato aprobado, dentro del mismo tope diario del catálogo. Nunca pisa lo que el dueño
 * escribió: solo llena lo que está vacío. Si no hay llave o se llegó al tope, el plato queda igual y
 * el cliente en inglés ve el nombre original (como hasta hoy). La respuesta no nombra al proveedor.
 */
export const PLATOS_POR_TANDA = 40;

const SISTEMA = `Traduces menús de restaurantes y tiendas del español al inglés de Estados Unidos.
Para cada elemento devuelve su mismo id y la traducción de su nombre, su descripción y su categoría.
Reglas: los nombres propios de platos típicos (arepa, pabellón, tequeños, empanada, cachapa, tacos, sushi)
se dejan como se conocen y, si ayuda, se aclaran en pocas palabras (por ejemplo «Reina pepiada arepa»).
No agregues nada que no diga el original. Si un campo viene vacío, devuélvelo vacío.`;

const MOLDE = {
  type: 'OBJECT',
  properties: {
    platos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          nombre: { type: 'STRING' },
          descripcion: { type: 'STRING' },
          categoria: { type: 'STRING' },
        },
      },
    },
  },
};

const respuesta = z.object({
  platos: z
    .array(
      z.object({
        id: z.string().max(80),
        nombre: z.string().trim().max(80).catch(''),
        descripcion: z.string().trim().max(300).catch(''),
        categoria: z.string().trim().max(40).catch(''),
      }),
    )
    .catch([]),
});

type Fila = {
  id: string;
  nombre_es: string;
  descripcion_es: string;
  categoria: string;
};

const hoy = () => new Date().toISOString().slice(0, 10);

/** Traduce al inglés lo que falte en el menú de un comercio. Devuelve cuántos platos se tocaron. */
export async function traducirMenuPendiente(env: Env, db: D1Database, rid: string) {
  if (!env.DEEPSEEK_API_KEY) return 0;
  const gasto = await db
    .prepare('SELECT SUM(microdolares) AS micro FROM catalogo_ia_gasto WHERE dia = ?')
    .bind(hoy())
    .first<{ micro: number | null }>();
  if (Number(gasto?.micro ?? 0) >= topeCatalogoMicro(env)) return 0;
  const { results } = await db
    .prepare(
      `SELECT id, nombre_es, descripcion_es, categoria FROM platos
       WHERE restaurante_id = ? AND eliminado = 0
         AND (nombre_en = '' OR (descripcion_es <> '' AND descripcion_en = '') OR (categoria <> '' AND categoria_en = ''))
       ORDER BY creado_en DESC LIMIT ?`,
    )
    .bind(rid, PLATOS_POR_TANDA)
    .all<Fila>();
  const filas = results ?? [];
  if (!filas.length) return 0;
  const r = await llamarModeloIa(env, {
    sistema: SISTEMA,
    texto: JSON.stringify(
      filas.map((f) => ({
        id: f.id,
        nombre: f.nombre_es,
        descripcion: f.descripcion_es,
        categoria: f.categoria,
      })),
    ),
    imagenes: [],
    json: MOLDE,
    salidaMaxima: 4096,
  });
  await db
    .prepare(
      `INSERT INTO catalogo_ia_gasto (dia, comercio_id, microdolares, llamadas) VALUES (?, ?, ?, 1)
       ON CONFLICT (dia, comercio_id) DO UPDATE SET microdolares = microdolares + excluded.microdolares,
         llamadas = llamadas + 1`,
    )
    .bind(hoy(), rid, costoMicroVerificacion(r.entrada, r.salida))
    .run();
  let crudo: unknown = {};
  try {
    crudo = JSON.parse(r.texto.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    console.error('menú: la traducción no vino en JSON', r.texto.slice(0, 200));
  }
  const ids = new Set(filas.map((f) => f.id));
  const cambios = respuesta.parse(crudo).platos.filter((p) => ids.has(p.id) && p.nombre);
  for (const p of cambios)
    await db
      .prepare(
        `UPDATE platos SET
           nombre_en = CASE WHEN nombre_en = '' THEN ? ELSE nombre_en END,
           descripcion_en = CASE WHEN descripcion_en = '' AND descripcion_es <> '' THEN ? ELSE descripcion_en END,
           categoria_en = CASE WHEN categoria_en = '' AND categoria <> '' THEN ? ELSE categoria_en END
         WHERE id = ? AND restaurante_id = ?`,
      )
      .bind(p.nombre, p.descripcion, p.categoria, p.id, rid)
      .run();
  return cambios.length;
}

/**
 * Después de responder al dueño (waitUntil): guardar nunca espera a la traducción ni falla por ella.
 * En las pruebas (sin contexto de ejecución) corre en línea.
 */
export async function traducirDespues(env: Env, db: D1Database, rid: string) {
  const trabajo = traducirMenuPendiente(env, db, rid).catch((e: unknown) => {
    console.error('menú: no se pudo traducir', e);
    return 0;
  });
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(trabajo);
  else await trabajo;
}
