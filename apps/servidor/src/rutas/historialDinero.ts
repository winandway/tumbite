import { Hono } from 'hono';
import type { Env } from '../env';
import { historialCsv, leerHistorial } from '../historialDinero';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';

/** C-HISTORIAL-DINERO: el historial de dinero de una persona o de todas (ver `historialDinero.ts`). */
export const historialDineroRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const DIA = /^\d{4}-\d{2}-\d{2}$/;
historialDineroRutas.get('/admin/historial-dinero', async (c) => {
  exigir(c, 'admin');
  const hoy = new Date().toISOString().slice(0, 10);
  const hace30 = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const desde = DIA.test(c.req.query('desde') ?? '') ? c.req.query('desde')! : hace30;
  const hasta = DIA.test(c.req.query('hasta') ?? '') ? c.req.query('hasta')! : hoy;
  if (desde > hasta)
    throw new ErrorDatos('La fecha inicial va antes que la final.', undefined, 400);
  if (Date.parse(hasta) - Date.parse(desde) > 366 * 86_400_000)
    throw new ErrorDatos('Elige un período de un año o menos.', undefined, 400);
  const persona = c.req.query('persona')?.slice(0, 64) || null;
  const csv = c.req.query('formato') === 'csv';
  const h = await leerHistorial(base(c), {
    personaId: persona,
    desde,
    hasta,
    limite: csv ? 5000 : 200,
  });
  if (csv)
    return new Response(`\uFEFF${historialCsv(h.filas)}`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="divoox-historial-${persona ? 'persona' : 'total'}-${desde}-a-${hasta}.csv"`,
        'cache-control': 'no-store',
      },
    });
  return c.json({ desde, hasta, ...h });
});
