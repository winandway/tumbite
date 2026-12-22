import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard; todos los países). La voz de Divoox que, en el celular del
 * conductor, saluda al pasajero por su nombre al iniciar y lo despide al terminar.
 *
 * - «Voz de bienvenida» del conductor: encendida de fábrica. Una fila por conductor (WITHOUT ROWID),
 *   solo cuando la cambia; mirar no escribe y guardar lo mismo tampoco.
 * - Los audios de los nombres de pila frecuentes viven en el almacén (`voz-nombre/<idioma>/…`), los
 *   sube `scripts/voz/subir-voces-almacen.mjs` y se sirven aquí con caché larga. Se generaron UNA vez
 *   con ElevenLabs, sin conexión (`scripts/voz/generar-voces.mjs`): aquí nunca se llama a ElevenLabs.
 *   No son datos de nadie: son nombres de pila de listas públicas.
 */
export const vozViaje = new Hono<{ Bindings: Env; Variables: Variables }>();

vozViaje.get('/conductor/voz-viaje', async (c) => {
  const u = exigir(c, 'repartidor');
  const f = await base(c)
    .prepare('SELECT activa FROM voz_viaje_conductor WHERE conductor_id = ?')
    .bind(u.id)
    .first<{ activa: number }>();
  return c.json({ activa: f ? f.activa === 1 : true });
});

const esquema = z.object({ activa: z.boolean() }).strict();

vozViaje.put('/conductor/voz-viaje', async (c) => {
  const u = exigir(c, 'repartidor');
  const { activa } = await leerCuerpo(c, esquema);
  await base(c)
    .prepare(
      `INSERT INTO voz_viaje_conductor (conductor_id, activa) VALUES (?, ?)
         ON CONFLICT (conductor_id) DO UPDATE
           SET activa = excluded.activa, actualizado_en = datetime('now')
           WHERE voz_viaje_conductor.activa != excluded.activa`,
    )
    .bind(u.id, activa ? 1 : 0)
    .run();
  return c.json({ ok: true, activa });
});

const ARCHIVO_VOZ = /^[a-z]{2,20}-(saludo|despedida)\.mp3$/;

vozViaje.on(['GET', 'HEAD'], '/voz/:idioma/:archivo', async (c) => {
  const { idioma, archivo } = c.req.param();
  if ((idioma !== 'es' && idioma !== 'en') || !ARCHIVO_VOZ.test(archivo))
    return c.text('No existe.', 404);
  if (!c.env.BUCKET) return c.text('No disponible.', 503);
  const clave = `voz-nombre/${idioma}/${archivo}`;
  const headers = new Headers({
    'content-type': 'audio/mpeg',
    'x-content-type-options': 'nosniff',
    // El mismo nombre siempre dice lo mismo: una semana de caché en el teléfono y en la red.
    'cache-control': 'public, max-age=604800',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  if (c.req.method === 'HEAD') {
    const dato = await c.env.BUCKET.head(clave);
    if (!dato) return c.text('No existe.', 404);
    if (typeof dato.size === 'number') headers.set('content-length', String(dato.size));
    headers.set('etag', dato.httpEtag);
    return new Response(null, { headers });
  }
  const obj = await c.env.BUCKET.get(clave);
  if (!obj) return c.text('No existe.', 404);
  headers.set('etag', obj.httpEtag);
  return new Response(obj.body, { headers });
});
