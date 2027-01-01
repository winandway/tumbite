import { type Context, Hono } from 'hono';
import type { Env } from '../env';
import type { Variables } from '../sesion';
import { type AvisoMeta, repartirAviso } from '../baseDelRemitente';
import { respaldoDeReferencia } from '../telefonoVuelta';
import { anotarEstadosWhatsapp, firmaMetaValida } from '../whatsapp';
import { anotarAvisoFalta } from '../whatsappFalta';
import { recibirWhatsappEntrantes } from '../whatsappEntrante';
import { anotarEstadosVerificar } from '../verificarCelularEnlace';

/**
 * C-WHATSAPP-ENTREGA (23 nov 2026, Gerencia): el aviso de estados de la app de Meta «Divoox Avisos»
 * (webhook, campo `messages`), en https://divoox.com/datos/whatsapp/aviso.
 * - GET: la verificación de Meta (hub.mode=subscribe y hub.verify_token igual a
 *   META_WHATSAPP_VERIFY_TOKEN) devuelve hub.challenge tal cual.
 * - POST: solo con la firma X-Hub-Signature-256 válida (META_APP_SECRET); anota sent / delivered /
 *   read / failed de cada mensaje y, si un código falló, lo manda por SMS al momento.
 * C-WHATSAPP-ENTRANTE: los mensajes que nos escriben entran a la bandeja de Camila (whatsappEntrante.ts).
 * C-WHATSAPP-FALTA: también la entrega de los mensajes «te falta» y el estado y la categoría de su
 * plantilla (campos `message_template_status_update` y `template_category_update` del mismo webhook).
 */
export const whatsappAviso = new Hono<{ Bindings: Env; Variables: Variables }>();

whatsappAviso.get('/whatsapp/aviso', (c) => {
  const esperado = c.env.META_WHATSAPP_VERIFY_TOKEN;
  const modo = c.req.query('hub.mode');
  const dado = c.req.query('hub.verify_token') ?? '';
  if (!esperado || modo !== 'subscribe' || dado !== esperado) return c.text('No autorizado', 403);
  return c.text(c.req.query('hub.challenge') ?? '', 200);
});

whatsappAviso.post('/whatsapp/aviso', async (c) => {
  const cuerpo = await c.req.text();
  if (!(await firmaMetaValida(c.env.META_APP_SECRET, cuerpo, c.req.header('x-hub-signature-256'))))
    return c.text('Firma no válida', 401);
  let aviso: Parameters<typeof anotarEstadosWhatsapp>[1];
  try {
    aviso = JSON.parse(cuerpo) as typeof aviso;
  } catch {
    return c.text('Cuerpo no válido', 400);
  }
  if (!c.env.DB) return c.json({ ok: true });
  // C-WHATSAPP-ENCUENTRA-SU-ESTADO: cada mensaje se atiende en la base donde vive la cuenta de ese número.
  let falla = false;
  for (const parte of await repartirAviso(c.env, aviso as AvisoMeta)) {
    const bien = await atenderAviso(parte.env, parte.env.DB!, parte.aviso as typeof aviso, c);
    falla ||= !bien;
  }
  if (falla) return c.text('Reintenta', 500);
  // Meta reintenta si no recibe 200: se contesta siempre que la firma sea buena.
  return c.json({ ok: true });
});

type Aviso = Parameters<typeof anotarEstadosWhatsapp>[1];

/** Lo que trae un aviso, en la base que le toca. Falso = un mensaje quedó a medias y Meta lo reintenta. */
async function atenderAviso(
  env: Env,
  db: D1Database,
  aviso: Aviso,
  c: Context<{ Bindings: Env; Variables: Variables }>,
): Promise<boolean> {
  const fallidas = await anotarEstadosWhatsapp(db, aviso);
  // C-WHATSAPP-ENTRANTE: lo que nos escriben entra a la bandeja de soporte. Si falla a medias, 500:
  // Meta reintenta y la marca por id del mensaje evita duplicar lo que ya entró.
  // C-CAMILA-AUDIO-SIN-ESPERA: una nota de voz sigue aparte; el aviso no espera a que se transcriba.
  let fondo: ((t: Promise<unknown>) => void) | undefined;
  try {
    const ctx = c.executionCtx;
    fondo = (t) => ctx.waitUntil(t);
  } catch {
    fondo = undefined; // sin contexto de ejecución se espera
  }
  try {
    await recibirWhatsappEntrantes(
      env,
      db,
      aviso as Parameters<typeof recibirWhatsappEntrantes>[2],
      fondo,
    );
  } catch (e) {
    console.error('whatsapp: mensaje entrante', String(e));
    return false;
  }
  await anotarAvisoFalta(db, aviso as Parameters<typeof anotarAvisoFalta>[1]).catch((e: unknown) =>
    console.error('whatsapp: aviso de la plantilla «te falta»', String(e)),
  );
  // C-CODIGO-LLEGA: la entrega de los enlaces «confirma tu celular» y la calidad del número (la tanda
  // se frena sola si Meta la baja).
  await anotarEstadosVerificar(db, aviso as Parameters<typeof anotarEstadosVerificar>[1]).catch(
    (e: unknown) => console.error('whatsapp: estados de «confirma tu celular»', String(e)),
  );
  for (const ref of fallidas)
    await respaldoDeReferencia(env, db, ref).catch((e: unknown) =>
      console.error('whatsapp: respaldo tras «failed»', String(e)),
    );
  return true;
}
