import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import {
  SERVICIOS_PRUEBA,
  drenarPruebasTimbre,
  lanzarPruebaTimbre,
  resultadoPruebaTimbre,
} from '../pruebaTimbre';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { zonaVisible } from './enVivo';

/**
 * C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia) — todos los países. «Probar timbre de la zona»,
 * dentro de Operación de ciudad. La lógica vive en `pruebaTimbre.ts`; aquí solo la puerta del panel:
 *
 * - `GET /admin/prueba-timbre?zona=…&servicio=moto|carro`: el resultado por conductor (solo lectura:
 *   mirar no escribe nada).
 * - `POST /admin/prueba-timbre`: manda la prueba (`todos`) o la repite a los que faltan (`faltan`).
 *   Queda en la auditoría con quién, dónde y a cuántos.
 *
 * El alcance de quien mira es el de Operación de ciudad: una ciudad fuera de su zona de trabajo es 404.
 */
export const pruebaTimbreRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const servicio = z.enum(SERVICIOS_PRUEBA);

pruebaTimbreRutas.get('/admin/prueba-timbre', async (c) => {
  exigir(c, 'admin');
  const zona = await zonaVisible(c, c.req.query('zona'));
  const s = servicio.safeParse(c.req.query('servicio') ?? 'moto');
  if (!s.success) return c.json({ error: 'Elige Moto o Carro.', campo: 'servicio' }, 422);
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre, pais: zona.pais },
    servicio: s.data,
    ...(await resultadoPruebaTimbre(base(c), zona.id, s.data, {
      ligero: c.req.query('ligero') === '1',
    })),
  });
});

const cuerpoPrueba = z.object({
  zona: z.string().min(1).max(60),
  servicio,
  // `continuar`: no anota a nadie nuevo; sigue mandando a los que quedaron en cola (lo pide la pantalla).
  modo: z.enum(['todos', 'faltan', 'continuar']).default('todos'),
});

pruebaTimbreRutas.post('/admin/prueba-timbre', async (c) => {
  const u = exigir(c, 'admin');
  const cuerpo = await leerCuerpo(c, cuerpoPrueba);
  const zona = await zonaVisible(c, cuerpo.zona);
  const db = base(c);
  const envio =
    cuerpo.modo === 'continuar'
      ? { tanda: '', enviadas: 0, omitidos: [] }
      : await lanzarPruebaTimbre(db, {
          zonaId: zona.id,
          servicio: cuerpo.servicio,
          modo: cuerpo.modo,
          porId: u.id,
        });
  if (cuerpo.modo !== 'continuar')
    await db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        u.id,
        'conductor.prueba_timbre',
        `zona:${zona.id}`,
        '{}',
        JSON.stringify({
          servicio: cuerpo.servicio,
          modo: cuerpo.modo,
          tanda: envio.tanda,
          enviadas: envio.enviadas,
          omitidos: envio.omitidos.length,
        }),
      )
      .run()
      .catch((e: unknown) => console.error('prueba de timbre: auditoría', e));
  // C-PRUEBA-TIMBRE-TANDAS: los avisos salen en tandas de 15 cada 3 s, en segundo plano (waitUntil);
  // la petición responde enseguida con lo que quedó en cola. Sin contexto de ejecución (las pruebas) se espera.
  const trabajo = drenarPruebasTimbre(c.env, db, {
    zonaId: zona.id,
    servicio: cuerpo.servicio,
    pais: zona.pais,
  }).catch((e: unknown) => console.error('prueba de timbre: tandas', e));
  if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(trabajo);
  else await trabajo;
  return c.json({
    ok: true,
    tanda: envio.tanda,
    enviadas: envio.enviadas,
    omitidos: envio.omitidos,
    ...(await resultadoPruebaTimbre(db, zona.id, cuerpo.servicio)),
  });
});
