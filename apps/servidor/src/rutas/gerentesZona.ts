import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import {
  aceptarAcuerdo,
  ascenderGerente,
  cambiarZonaGerente,
  guardarPorcentajes,
  liquidacionesDe,
  listarGerentes,
  marcarPagada,
  nombrarGerente,
  quitarGerente,
} from '../gerentesZona';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-GERENTE-ZONA (30 nov 2026): las rutas del Gerente de Zona. Las del equipo de Divoox van con el
 * permiso de superadmin de las demás de personas; «acuerdo» es del propio gerente en Divoox Driver.
 * La lógica vive en `gerentesZona.ts`.
 */
export const gerentesZona = new Hono<{ Bindings: Env; Variables: Variables }>();

const pct = z
  .number({ error: 'Escribe un número entero de 0 a 50.' })
  .int({ error: 'Escribe un número entero de 0 a 50.' })
  .min(0, { error: 'Escribe un número entero de 0 a 50.' })
  .max(50, { error: 'Escribe un número entero de 0 a 50.' });
const zonaId = z.string().trim().min(2, { error: 'Elige una zona.' }).max(60);

gerentesZona.get('/admin/gerentes-zona', async (c) => {
  exigir(c, 'admin');
  return c.json(await listarGerentes(base(c)));
});

gerentesZona.get('/admin/gerentes-zona/:id/liquidaciones', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const g = await db
    .prepare('SELECT id FROM gerentes_zona WHERE id = ?')
    .bind(c.req.param('id'))
    .first();
  if (!g) throw new ErrorDatos('No encontramos ese Gerente de Zona.', undefined, 404);
  const liquidaciones = await liquidacionesDe(db, c.req.param('id'));
  return c.json({ liquidaciones });
});

gerentesZona.post('/admin/gerentes-zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioId: z.string().trim().min(1, { error: 'Elige a la persona.' }).max(80),
      zonaId,
    }),
  );
  const gerente = await nombrarGerente(c.env, base(c), { ...d, actorId: u.id });
  return c.json({ gerente }, 201);
});

gerentesZona.put('/admin/gerentes-zona/porcentajes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ saldo: pct, equipo: pct, extraDirector: pct }));
  return c.json({ porcentajes: await guardarPorcentajes(base(c), u.id, d) });
});

gerentesZona.post('/admin/gerentes-zona/liquidaciones/:id/pagada', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      referencia: z
        .string()
        .trim()
        .min(2, { error: 'Escribe la referencia del pago.' })
        .max(120, { error: 'La referencia es muy larga.' }),
    }),
  );
  const liquidacion = await marcarPagada(base(c), c.req.param('id'), d.referencia, u.id);
  return c.json({ liquidacion });
});

gerentesZona.post('/admin/gerentes-zona/:id/ascender', async (c) => {
  const u = exigir(c, 'admin');
  return c.json({ gerente: await ascenderGerente(base(c), c.req.param('id'), u.id) });
});

gerentesZona.post('/admin/gerentes-zona/:id/zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ zonaId }));
  return c.json({
    gerente: await cambiarZonaGerente(base(c), c.req.param('id'), d.zonaId, u.id),
  });
});

gerentesZona.post('/admin/gerentes-zona/:id/quitar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      motivo: z
        .string()
        .trim()
        .min(3, { error: 'Escribe el motivo.' })
        .max(500, { error: 'El motivo es muy largo.' }),
    }),
  );
  return c.json({
    gerente: await quitarGerente(base(c), c.req.param('id'), d.motivo, u.id),
  });
});

/** El propio Gerente de Zona acepta su acuerdo desde «Mi equipo» de Divoox Driver. */
gerentesZona.post('/repartidor/mi-equipo/acuerdo', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ version: z.string().trim().min(1).max(40) }));
  return c.json(await aceptarAcuerdo(base(c), u.id, d.version));
});
