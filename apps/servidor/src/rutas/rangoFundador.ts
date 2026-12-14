import { Hono } from 'hono';
import { z } from 'zod';
import { TOPE_FUNDADOR_MAXIMO } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { esDueno } from '../accesoInterno';
import { cambiarTopeFundador, rangoDeConductor, resumenRangoFundador } from '../rangoFundador';

/**
 * C-RANGO-FUNDADOR — las rutas del rango de «Conductor fundador».
 * - El conductor lee su rango (Driver lo muestra en Cuenta; el perfil público lo trae aparte).
 * - El equipo ve, por ciudad, el tope, cuántos fundadores hay y cuántos cupos quedan, y el registro.
 * - Solo el DUEÑO cambia el tope de una ciudad; queda en el registro con su nombre.
 */
export const rangoFundador = new Hono<{ Bindings: Env; Variables: Variables }>();

rangoFundador.get('/repartidor/rango-fundador', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json({ rango: await rangoDeConductor(base(c), u.id) });
});

rangoFundador.get('/admin/rango-fundador', async (c) => {
  const u = exigir(c, 'admin');
  return c.json({ ...(await resumenRangoFundador(base(c))), dueno: esDueno(c.env, u.correo) });
});

rangoFundador.put('/admin/rango-fundador/zonas/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ tope: z.number().int().min(0).max(TOPE_FUNDADOR_MAXIMO) }),
  );
  if (!esDueno(c.env, u.correo))
    throw new ErrorDatos('El tope lo cambia solo el dueño de Divoox.', undefined, 403);
  const db = base(c);
  const zonaId = c.req.param('zona');
  const zona = await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(zonaId).first();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  const cambio = await cambiarTopeFundador(db, {
    zonaId,
    tope: d.tope,
    porId: u.id,
    porNombre: u.nombre ?? '',
  });
  return c.json({ cambio, ...(await resumenRangoFundador(db)), dueno: true });
});
