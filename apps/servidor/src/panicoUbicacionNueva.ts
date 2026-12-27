import type { Context } from 'hono';
import { z } from 'zod';

const casillas = z.object({
  lat: z.number().min(-90).max(90).optional().catch(undefined),
  lng: z.number().min(-180).max(180).optional().catch(undefined),
  pedidoId: z.string().max(80).optional().catch(undefined),
});

/**
 * C-EMERGENCIA-SIN-CUERPO (27 dic 2026) — todos los países. Lo que manda la app al tocar el botón de
 * emergencia. NUNCA responde un error: el botón del viaje de Driver manda la petición SIN cuerpo, el
 * servidor la rechazaba con un 400 que la app callaba, y nadie del equipo se enteraba. Cada casilla va
 * por su cuenta: un dato malo se descarta y los demás se conservan. Media ubicación no es ubicación.
 */
export async function leerEmergencia(c: Context): Promise<z.infer<typeof casillas>> {
  const cuerpo: unknown = await c.req.json().catch(() => null);
  const r = casillas.safeParse(cuerpo);
  if (!r.success) return {};
  const { lat, lng, pedidoId } = r.data;
  return lat === undefined || lng === undefined ? { pedidoId } : { lat, lng, pedidoId };
}
