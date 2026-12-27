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
/**
 * C-DESCARGA-SIN-REDIRECCION: no se sigue ninguna redirección, para que el token no salga de Meta. Tiene que ser
 * `manual`: el motor de Cloudflare no acepta `error` y falla ANTES de salir, siempre. Con `manual`, un salto
 * llega como respuesta 3xx, que no es `ok` y se trata como «no disponible».
 */
const SIN_SALTOS = 'manual' as const;

/** Por qué no se pudo bajar un archivo (C-CAMILA-ESCUCHA: cada fallo se distingue). */
export type MotivoSinMedia = 'sin_token' | 'no_disponible' | 'temporal' | 'grande' | 'origen';
export type MediaBajada =
  { ok: true; bytes: Uint8Array; mime: string } | { ok: false; motivo: MotivoSinMedia };

/** C-CAMILA-AUDIO-SIN-ESPERA: lo que se espera al bajar una nota de voz (con transcribirla, 27 s como mucho). */
const TOPE_DATOS_MS = 4_000;
const TOPE_BAJAR_MS = 8_000;
/**
 * Lo mismo que `bajarMediaWhatsapp`, pero dice POR QUÉ no se pudo: el archivo ya no está en Meta
 * (`no_disponible`), Meta está caído o lento (`temporal`), pesa más que el tope (`grande`) o la
 * dirección no era de Meta (`origen`). Nunca lanza.
 */
export async function bajarMediaConMotivo(
  env: Env,
  mediaId: string,
  tope = TOPE_MEDIA_BYTES,
): Promise<MediaBajada> {
  const no = (motivo: MotivoSinMedia): MediaBajada => ({ ok: false, motivo });
  if (!env.META_WHATSAPP_TOKEN || !/^[A-Za-z0-9_-]{1,80}$/.test(mediaId)) return no('sin_token');
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : VERSION_META;
  const auth = { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` };
  const temporal = (r: Response) => r.status === 408 || r.status === 429 || r.status >= 500;
  try {
    const info = await fetch(`${baseMeta(env)}/${version}/${mediaId}`, {
      redirect: SIN_SALTOS,
      headers: auth,
      signal: AbortSignal.timeout(TOPE_DATOS_MS),
    });
    if (!info.ok) return no(temporal(info) ? 'temporal' : 'no_disponible');
    const d = (await info.json().catch(() => null)) as {
      url?: string;
      mime_type?: string;
      file_size?: number;
    } | null;
    if (!d?.url) return no('no_disponible');
    if (Number(d.file_size ?? 0) > tope) return no('grande');
    // La dirección temporal es de Meta (lookaside.fbsbx.com); nunca se sigue otra.
    let destino: URL;
    try {
      destino = new URL(d.url);
    } catch {
      return no('origen');
    }
    const deMeta =
      destino.protocol === 'https:' &&
      (/(^|\.)fbsbx\.com$/.test(destino.hostname) || /(^|\.)facebook\.com$/.test(destino.hostname));
    const local = new URL(baseMeta(env)).hostname === destino.hostname;
    if (!deMeta && !local) return no('origen');
    const archivo = await fetch(destino, {
      redirect: SIN_SALTOS,
      headers: auth,
      signal: AbortSignal.timeout(TOPE_BAJAR_MS),
    });
    if (!archivo.ok) return no(temporal(archivo) ? 'temporal' : 'no_disponible');
    if (!archivo.body) return no('no_disponible');
    if (Number(archivo.headers.get('content-length')) > tope) return no('grande');
    const lector = archivo.body.getReader();
    const partes: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const r = await lector.read();
      if (r.done) break;
      total += r.value.byteLength;
      if (total > tope) {
        await lector.cancel();
        return no('grande');
      }
      partes.push(r.value);
    }
    if (!total) return no('no_disponible');
    const bytes = new Uint8Array(total);
    let inicio = 0;
    for (const parte of partes) {
      bytes.set(parte, inicio);
      inicio += parte.byteLength;
    }
    return { ok: true, bytes, mime: String(d.mime_type ?? '') };
  } catch {
    // Se cortó la conexión o venció la espera: es de las que se pueden reintentar.
    return no('temporal');
  }
}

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
    redirect: SIN_SALTOS,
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
    redirect: SIN_SALTOS,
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
