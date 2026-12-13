import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';

/**
 * C-BUSCADOR-SIN-RESULTADO (12 dic 2026, orden de Richard) — todos los países. Lo que la gente busca
 * en Docs y no encuentra se anota para ir sumando sinónimos y guías que faltan. El equipo lo ve en el
 * panel (Camila → «Búsquedas en Docs»).
 *
 * Sin datos personales: se guarda solo la palabra (sin acentos ni mayúsculas) y el idioma. Ni la
 * cuenta, ni el aparato, ni la dirección de internet. Lo que parezca un correo, un teléfono, un
 * número largo o un enlace se descarta sin guardar.
 *
 * Presupuesto de escrituras: una fila por palabra e idioma con un contador (no una fila por
 * búsqueda). La web manda una sola vez por búsqueda, cuando la persona dejó de escribir. Aquí, una
 * misma palabra cuenta como mucho una vez cada ESPERA_MINUTOS y en un día no se tocan más de
 * TOPE_PALABRAS_DIA palabras: aunque un robot insista, las escrituras quedan acotadas.
 */
export const TOPE_PALABRAS_DIA = 400;
export const ESPERA_MINUTOS = 30;
/** Cuántas se muestran en el panel, las más buscadas primero. */
const LISTA = 200;

const Cuerpo = z
  .object({
    termino: z.string().min(3).max(60),
    idioma: z.enum(['es', 'en']),
  })
  .strict();

/** La palabra tal como se guarda, o null si no se debe guardar (corta, larga o con un dato personal). */
export function terminoLimpio(texto: string): string | null {
  const limpio = texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ@.:/ -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (limpio.length < 3 || limpio.length > 60) return null;
  if (/@|\d{4,}|https?:|www\./.test(limpio)) return null;
  if (!/[a-zñ]{3,}/.test(limpio)) return null;
  return limpio;
}

export const docsBusquedas = new Hono<{ Bindings: Env; Variables: Variables }>();

docsBusquedas.post('/docs/busqueda-sin-resultado', async (c) => {
  const d = await leerCuerpo(c, Cuerpo);
  const termino = terminoLimpio(d.termino);
  // Lo que no se guarda responde igual: la web no tiene nada que hacer con el motivo.
  if (!termino) return c.json({ ok: true });
  const db = base(c);
  const [fila, hoy] = await Promise.all([
    db
      .prepare(
        `SELECT (ultima_en > datetime('now', ?)) AS reciente, (ultima_en >= date('now')) AS de_hoy
           FROM docs_busquedas_sin_resultado WHERE termino = ? AND idioma = ?`,
      )
      .bind(`-${ESPERA_MINUTOS} minutes`, termino, d.idioma)
      .first<{ reciente: number; de_hoy: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM docs_busquedas_sin_resultado WHERE ultima_en >= date('now')",
      )
      .first<{ n: number }>(),
  ]);
  if (fila?.reciente) return c.json({ ok: true });
  if (!fila?.de_hoy && (hoy?.n ?? 0) >= TOPE_PALABRAS_DIA) {
    // Visible en los registros: es señal de abuso o de que el buscador dejó de encontrar.
    console.error('[docs] tope diario de búsquedas sin resultado: hoy no se anotan más palabras');
    return c.json({ ok: true });
  }
  await db
    .prepare(
      `INSERT INTO docs_busquedas_sin_resultado (termino, idioma) VALUES (?, ?)
       ON CONFLICT (termino, idioma) DO UPDATE SET veces = veces + 1, ultima_en = datetime('now')`,
    )
    .bind(termino, d.idioma)
    .run();
  return c.json({ ok: true });
});

/** La lista para el equipo: lo que falta atender (o se volvió a buscar después de atenderlo). */
docsBusquedas.get('/admin/camila/docs-busquedas', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      `SELECT termino, idioma, veces, primera_en AS primeraEn, ultima_en AS ultimaEn
         FROM docs_busquedas_sin_resultado
        WHERE atendida_en IS NULL OR ultima_en > atendida_en
        ORDER BY veces DESC, ultima_en DESC LIMIT ?`,
    )
    .bind(LISTA)
    .all<{ termino: string; idioma: string; veces: number; primeraEn: string; ultimaEn: string }>();
  return c.json({ busquedas: results });
});

/** «Ya la atendí»: se agregó el sinónimo o la guía. Si la vuelven a buscar sin éxito, reaparece. */
docsBusquedas.post('/admin/camila/docs-busquedas/atendida', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, Cuerpo);
  await base(c)
    .prepare(
      `UPDATE docs_busquedas_sin_resultado SET atendida_en = datetime('now'), veces = 0
        WHERE termino = ? AND idioma = ?`,
    )
    .bind(d.termino, d.idioma)
    .run();
  return c.json({ ok: true });
});
