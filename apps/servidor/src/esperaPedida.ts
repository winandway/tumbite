import type { Env } from './env';
import { anotarEsperaPorAvisar, pasarEsperaLotes } from './lugarEspera';
import { guardarError } from './errores';

// ───────────────────── Pasar a los que esperan, pedido por un guion ─────────────────────

/**
 * Un guion de apertura (que escribe por la consulta de la base, sin pasar por las rutas del panel) no
 * dispara el paso de los que esperan su ciudad (`pasarEsperaAlAbrir`). Para eso deja la clave
 * `config.espera_pedida:<zona>` (valor: desde dónde sigue, vacío al empezar) y el reloj la atiende en su
 * vuelta de cada hora con la MISMA pieza que las rutas: de a lotes, sin avisar a nadie (el aviso de
 * apertura sale solo con la confirmación del equipo, C-ESPERA-APERTURA). Al terminar, borra la clave.
 */
export const PREFIJO_ESPERA_PEDIDA = 'espera_pedida:';
/** Zonas que atiende el reloj por vuelta (cada una con sus lotes). */
export const ESPERAS_PEDIDAS_POR_VUELTA = 2;

export async function pasarEsperasPedidas(env: Env, db: D1Database, produccion: boolean) {
  const { results } = await db
    .prepare(
      `SELECT clave, valor FROM config WHERE clave >= ?1 AND clave < ?2 ORDER BY clave LIMIT ${ESPERAS_PEDIDAS_POR_VUELTA}`,
    )
    // El rango del prefijo usa el índice de la llave primaria (sin LIKE): «:» + 1 = «;».
    .bind(PREFIJO_ESPERA_PEDIDA, `${PREFIJO_ESPERA_PEDIDA.slice(0, -1)};`)
    .all<{ clave: string; valor: string }>();
  const hechas: { zona: string; pasaron: number; quedan: number }[] = [];
  for (const f of results) {
    const zona = f.clave.slice(PREFIJO_ESPERA_PEDIDA.length);
    try {
      const r = await pasarEsperaLotes(env, db, zona, {
        desde: f.valor ? f.valor : null,
        produccion,
      });
      if (r.siguiente) {
        await db
          .prepare('UPDATE config SET valor = ? WHERE clave = ?')
          .bind(r.siguiente, f.clave)
          .run();
      } else {
        await anotarEsperaPorAvisar(db, zona, produccion);
        await db.prepare('DELETE FROM config WHERE clave = ?').bind(f.clave).run();
      }
      hechas.push({ zona, pasaron: r.pasaron, quedan: r.quedan });
    } catch (e) {
      console.error('espera pedida: no se pudo pasar a los que esperan', zona, e);
      await guardarError(db, 'ESPERA', `espera-pedida/${zona}`, e).catch(() => undefined);
    }
  }
  return hechas;
}
