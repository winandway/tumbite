import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { saludVerificacionIa } from '../verificacionIa';
import {
  TOPE_DIA_MAXIMO,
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
  const db = base(c);
  // C-KYC-AUTO: las zonas para el interruptor por país y por zona, y cómo está leyendo la IA hoy
  // (si falla, nada se aprueba solo: todo va al equipo).
  const [muestra, zonas, ia] = await Promise.all([
    muestraDelRobot(db),
    db
      .prepare(
        'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 500',
      )
      .all<{ id: string; nombre: string; pais: string }>(),
    saludVerificacionIa(c.env, db).catch(() => 'error' as const),
  ]);
  return c.json({ ...muestra, zonas: zonas.results, ia });
});

robotIdentidadRutas.put('/admin/robot-identidad', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      topeHora: z.number().int().min(1).max(TOPE_HORA_MAXIMO),
      muestraDia: z.number().int().min(1).max(50),
      // C-KYC-AUTO: lo que un panel de antes no manda se queda como estaba.
      topeDia: z.number().int().min(1).max(TOPE_DIA_MAXIMO).optional(),
      paises: z.record(z.string().regex(/^[A-Za-z]{2}$/), z.boolean()).optional(),
      zonas: z.record(z.string().min(1).max(60), z.boolean()).optional(),
      vehiculo: z.boolean().optional(),
      pedirFotos: z.boolean().optional(),
      avisosVencimiento: z.boolean().optional(),
      recordatorios: z.boolean().optional(),
    }),
  );
  const db = base(c);
  const config = await guardarConfigRobot(db, yo.id, d);
  // Al encenderlo, la primera vuelta corre ya (lo que está en verde no espera a la próxima hora).
  const vuelta = config.activo ? await correrRobotIdentidad(c.env, db) : null;
  return c.json({
    config,
    aprobadas: vuelta?.aprobadas.length ?? 0,
    pedidas: vuelta?.pedidas.length ?? 0,
  });
});
