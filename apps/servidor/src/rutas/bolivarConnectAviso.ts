import { Hono } from 'hono';
import { leerAviso, motivoApagado } from '../bolivarConnect';
import type { Env } from '../env';
import type { Variables } from '../sesion';

/**
 * C-BOLIVAR-CONNECT-SOLO-PRUEBAS (17 dic 2026): el aviso (webhook) de Bolívar Connect, en
 * `POST /datos/bolivar-connect/aviso`. Etapa 1, SOLO pruebas y SIN efecto en el dinero:
 * - apagado, sin secreto o en producción → 404: la ruta «no existe» (nadie puede sondearla);
 * - firma mala o vieja → 401; cuerpo que no se entiende → 400;
 * - firma buena → 200 y nada más: no acredita, no descuenta, no escribe en ninguna base.
 * La etapa 2 (con la orden de Richard) guarda cada aviso una sola vez por su id, lee el pago completo y
 * recién ahí cierra el asiento, igual que `avisos_stripe`.
 */
export const bolivarConnectAviso = new Hono<{ Bindings: Env; Variables: Variables }>();

bolivarConnectAviso.post('/bolivar-connect/aviso', async (c) => {
  const host = new URL(c.req.url).host;
  if (motivoApagado(c.env, host) || !c.env.BOLIVAR_CONNECT_WEBHOOK_SECRET)
    return c.json({ error: 'no_disponible' }, 404);
  const lectura = await leerAviso(c.env, {
    cuerpo: await c.req.text(),
    firma: c.req.header('x-signature'),
    marca: c.req.header('x-timestamp'),
    host,
  });
  if (!lectura.ok) {
    if (lectura.motivo === 'cuerpo') return c.json({ error: 'cuerpo_invalido' }, 400);
    return c.json({ error: 'firma_invalida' }, 401);
  }
  return c.json({ ok: true, id: lectura.aviso.id, tipo: lectura.aviso.tipo });
});
