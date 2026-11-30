import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import {
  TOPE_HORA_MAXIMO,
  correrRobotIdentidad,
  guardarConfigRobot,
  muestraDelRobot,
} from '../robotIdentidad';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026, roadmap 0.5): Verificaciones → Configuración. El interruptor, el tope
 * por hora y la muestra del día de lo que aprobó el robot. Mirar no escribe.
 */
export const robotIdentidadRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

robotIdentidadRutas.get('/admin/robot-identidad', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  return c.json(await muestraDelRobot(base(c)));
});

robotIdentidadRutas.put('/admin/robot-identidad', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      topeHora: z.number().int().min(1).max(TOPE_HORA_MAXIMO),
      muestraDia: z.number().int().min(1).max(50),
    }),
  );
  const db = base(c);
  const config = await guardarConfigRobot(db, yo.id, d);
  // Al encenderlo, la primera vuelta corre ya (lo que está en verde no espera a la próxima hora).
  const vuelta = config.activo ? await correrRobotIdentidad(c.env, db) : null;
  return c.json({ config, aprobadas: vuelta?.aprobadas.length ?? 0 });
});
