import { type Context, Hono } from 'hono';
import type { Env } from '../env';
import { ErrorDatos } from '../validar';
import { type Variables, base, exigir } from '../sesion';
import { esCanalHistorial, historialComunicaciones } from '../comunicaciones';

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard) — todos los países. La pestaña «Mensajes» de la
 * ficha: todo lo que se le mandó a la persona o se conversó con ella. Mirar no escribe. Cada ruta va
 * con el permiso y el alcance de su ficha (rutasAdmin.ts).
 */
export const comunicacionesRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

async function responder(
  c: Context<{ Bindings: Env; Variables: Variables }>,
  usuarioId: string | null | undefined,
) {
  if (!usuarioId) throw new ErrorDatos('Esa cuenta no existe.', undefined, 404);
  const db = base(c);
  const existe = await db
    .prepare('SELECT 1 AS si FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ si: number }>();
  if (!existe) throw new ErrorDatos('Esa cuenta no existe.', undefined, 404);
  const canal = c.req.query('canal') ?? '';
  const idioma = c.req.query('idioma') === 'en' ? 'en' : 'es';
  const mensajes = await historialComunicaciones(db, usuarioId, {
    canal: esCanalHistorial(canal) ? canal : null,
    idioma,
  });
  return c.json({ mensajes });
}

comunicacionesRutas.get('/admin/clientes/:id/mensajes', async (c) => {
  exigir(c, 'admin');
  return responder(c, c.req.param('id'));
});
comunicacionesRutas.get('/admin/repartidores/:id/mensajes', async (c) => {
  exigir(c, 'admin');
  return responder(c, c.req.param('id'));
});
// El comercio: lo que se le mandó a la cuenta dueña del negocio.
comunicacionesRutas.get('/admin/restaurantes/:id/mensajes', async (c) => {
  exigir(c, 'admin');
  const r = await base(c)
    .prepare('SELECT dueno_id FROM restaurantes WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ dueno_id: string }>();
  return responder(c, r?.dueno_id);
});
