import type { Env } from './env';
import { baseMeta } from './whatsappFalta';

/**
 * C-CAMILA-DOCUMENTOS (1 dic 2026) — todos los países. Baja de Meta la foto (o el PDF) que alguien mandó
 * por WhatsApp para verificación o a pedido de soporte autorizado. Dos
 * pasos de la Cloud API: el id del archivo da una dirección temporal y esa dirección, con el mismo token,
 * da los bytes. Tope de 5 MB (el de los documentos del vehículo); nada se guarda fuera de la verificación.
 */
export const TOPE_MEDIA_BYTES = 5 * 1024 * 1024;
const VERSION_META = 'v25.0';

export async function bajarMediaWhatsapp(
  env: Env,
  mediaId: string,
  uso: 'soporte' | 'verificacion' = 'verificacion',
): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!env.META_WHATSAPP_TOKEN || !/^[A-Za-z0-9_-]{1,80}$/.test(mediaId)) return null;
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  const auth = { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` };
  const info = await fetch(`${baseMeta(env)}/${version}/${mediaId}`, {
    redirect: 'error',
    headers: auth,
    signal: AbortSignal.timeout(10_000),
  });
  function disponible(r: Response) {
    if (uso === 'soporte' && (r.status === 408 || r.status === 429 || r.status >= 500))
      throw new Error('Descarga temporalmente no disponible');
    return r.ok;
  }
  if (!disponible(info)) return null;
  const d = (await info.json().catch((error: unknown) => {
    if (uso === 'soporte') throw error;
    return null;
  })) as {
    url?: string;
    mime_type?: string;
    file_size?: number;
  } | null;
  if (!d?.url || Number(d.file_size ?? 0) > TOPE_MEDIA_BYTES) return null;
  // La dirección temporal es de Meta (lookaside.fbsbx.com); nunca se sigue otra.
  let destino: URL;
  try {
    destino = new URL(d.url);
  } catch {
    return null;
  }
  const deMeta =
    destino.protocol === 'https:' &&
    (/(^|\.)fbsbx\.com$/.test(destino.hostname) || /(^|\.)facebook\.com$/.test(destino.hostname));
  const local = new URL(baseMeta(env)).hostname === destino.hostname;
  if (!deMeta && !local) return null;
  const archivo = await fetch(destino, {
    redirect: 'error',
    headers: auth,
    signal: AbortSignal.timeout(20_000),
  });
  if (!disponible(archivo)) return null;
  if (!archivo.body || Number(archivo.headers.get('content-length')) > TOPE_MEDIA_BYTES)
    return null;
  const lector = archivo.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const r = await lector.read();
    if (r.done) break;
    total += r.value.byteLength;
    if (total > TOPE_MEDIA_BYTES) {
      await lector.cancel();
      return null;
    }
    partes.push(r.value);
  }
  const bytes = new Uint8Array(total);
  let inicio = 0;
  for (const parte of partes) {
    bytes.set(parte, inicio);
    inicio += parte.byteLength;
  }
  if (!bytes.byteLength || bytes.byteLength > TOPE_MEDIA_BYTES) return null;
  return { bytes, mime: String(d.mime_type ?? '') };
}
