import { Hono } from 'hono';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { leerClientesNuevos } from '../clientesNuevos';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';

/** C-CLIENTES-PANEL: contadores y lista de clientes nuevos (ver `clientesNuevos.ts`). Solo lee. */
export const clientesNuevosRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

clientesNuevosRutas.get('/admin/clientes-nuevos', async (c) => {
  exigir(c, 'admin');
  const tz = Number(c.req.query('tz'));
  const limite = Number(c.req.query('limite'));
  return c.json(
    await leerClientesNuevos(base(c), {
      ahora: new Date(),
      tz: Number.isInteger(tz) && Math.abs(tz) <= 840 ? tz : 0,
      zona: c.req.query('zona')?.slice(0, 40) || null,
      limite: Number.isFinite(limite) && limite > 0 ? limite : 100,
      alcance: alcanceObjetoSql(accesoDe(c), 'persona', 'u.id'),
      sinCelular: c.req.query('sinCelular') === '1',
    }),
  );
});
