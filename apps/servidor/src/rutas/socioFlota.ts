import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { crearSocioFlota, listarSocios, miFlota, unirCuentaSocio } from '../socioFlota';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sitioPublico } from './programaReferidos';

/**
 * C-SOCIO-FLOTA (16 dic 2026): el superadmin crea al Socio de Flota (persona y ciudad) con su código,
 * su enlace y su QR, y une su cuenta de Divoox. El socio ve «Mi flota» (solo lo suyo). Mirar no escribe.
 */
export const socioFlota = new Hono<{ Bindings: Env; Variables: Variables }>();

socioFlota.get('/admin/socios-flota', async (c) => {
  exigir(c, 'admin');
  return c.json({ socios: await listarSocios(base(c), sitioPublico(c)) });
});

socioFlota.post('/admin/socios-flota', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3).max(80),
      zonaId: z.string().min(1).max(64),
    }),
  );
  const db = base(c);
  const r = await crearSocioFlota(db, { ...d, autorId: u.id });
  const socio = (await listarSocios(db, sitioPublico(c))).find((s) => s.id === r.id);
  return c.json({ socio }, 201);
});

socioFlota.put('/admin/socios-flota/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ cuenta: z.string().trim().min(5).max(120) }));
  const r = await unirCuentaSocio(base(c), {
    id: c.req.param('id'),
    cuenta: d.cuenta,
    autorId: u.id,
  });
  return c.json({ ok: true, cuenta: r.nombre });
});

/** «Mi flota» del Socio de Flota: solo los conductores que vinieron de su código. */
socioFlota.get('/socio-flota/mi-flota', async (c) => {
  const u = exigir(c);
  const vista = await miFlota(base(c), u.id, sitioPublico(c));
  if (!vista) throw new ErrorDatos('Esta cuenta no tiene una flota.', undefined, 404);
  c.header('cache-control', 'no-store');
  return c.json(vista);
});
