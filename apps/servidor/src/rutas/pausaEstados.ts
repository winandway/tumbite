import { Hono } from 'hono';
import { z } from 'zod';
import { exigirPermiso } from '../accesoInterno';
import { TERRITORIOS_VE } from '../territorios';
import { CELDAS, type Celda, LISTA_CELDAS, baseCentral, celdasEncendidas } from '../celdas';
import type { Env } from '../env';
import { CLAVE_PAUSA, leerLista, olvidarPausa } from '../pausaEstados';
import { type Variables, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-PAUSA-POR-ESTADO (16 dic 2026) — Venezuela · servidor. El interruptor de cada estado en
 * Configuración. Solo el equipo con permiso de configuración; la lista vive en la central. Cada cambio queda con quién y cuándo.
 *  - GET /datos/admin/estados-pausa: los estados con su base encendida y si están en pausa.
 *  - PUT /datos/admin/estados-pausa/:celda { pausa }: pausa o reanuda ese estado.
 */
export const pausaEstadosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

/** El nombre de cada celda para el equipo (el estado, no el código). */
export const NOMBRE_CELDA: ReadonlyMap<Celda, string> = new Map<Celda, string>([
  ['US', 'Estados Unidos'],
  ...TERRITORIOS_VE.map((t) => [t.celda, t.nombre] as [Celda, string]),
]);

async function leer(db: D1Database) {
  const f = await db
    .prepare('SELECT valor, actualizado_en FROM config WHERE clave = ?')
    .bind(CLAVE_PAUSA)
    .first<{ valor: string; actualizado_en: string }>();
  return { lista: leerLista(f?.valor), cambiado: f?.actualizado_en ?? null };
}

/**
 * La lista vive SIEMPRE en la central, aunque el panel pida la vista de todos los estados (la entrada
 * repite la lectura en cada estado y junta las respuestas: cada fila lleva su `id` para no repetirse).
 */
function central(c: { env: Env }): D1Database {
  const db = baseCentral(c.env);
  if (!db) throw new ErrorDatos('La configuración no está disponible.', undefined, 503);
  return db;
}

pausaEstadosRutas.get('/admin/estados-pausa', async (c) => {
  exigir(c, 'admin');
  exigirPermiso(c, 'config.ver');
  const { lista, cambiado } = await leer(central(c));
  const encendidas = celdasEncendidas(c.env);
  return c.json({
    cambiado,
    estados: LISTA_CELDAS.filter((x) => encendidas.has(x)).map((x) => ({
      id: x,
      celda: x,
      nombre: NOMBRE_CELDA.get(x) ?? x,
      pausa: lista.includes(x),
    })),
  });
});

pausaEstadosRutas.put('/admin/estados-pausa/:celda', async (c) => {
  exigir(c, 'admin');
  exigirPermiso(c, 'config.editar');
  const celda = c.req.param('celda').toUpperCase();
  if (!Object.hasOwn(CELDAS, celda)) throw new ErrorDatos('Ese estado no existe.', 'celda', 404);
  const { pausa } = await leerCuerpo(c, z.object({ pausa: z.boolean() }));
  const db = central(c);
  const actual = new Set((await leer(db)).lista);
  if (pausa) actual.add(celda);
  else actual.delete(celda);
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_PAUSA, JSON.stringify([...actual].sort()))
    .run();
  console.warn(`estados: ${celda} ${pausa ? 'EN PAUSA' : 'reanudado'} por el equipo`);
  olvidarPausa();
  return c.json({ ok: true, celda, pausa });
});
