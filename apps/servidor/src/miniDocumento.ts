import { TAMANOS_FOTO, medidasWebp } from '@tumbite/compartido';
import { ErrorDatos } from './validar';
import { tipoReal } from './rutas/fotos';
import { sinCapaHdr } from './sinCapaHdr';

/**
 * C-FICHA-MINIATURAS (25 dic 2026, Richard: «Sí, miniaturas») — todos los países.
 *
 * La ficha de un conductor bajaba cada documento ORIGINAL (hasta 2,4 MB cada uno, unos 7 MB por ficha)
 * solo para pintar tarjetas de 258 px. Ahora cada tarjeta pide «?mini=1» y recibe una copia WebP de
 * 640 px que vive JUNTO al original (`<clave>-m.webp`, en la misma carpeta de la persona: se borra
 * con su cuenta). El original no se toca, no se recomprime y es lo que abre la lupa (C-LECTOR-PAPELES).
 *
 * Un Worker no tiene con qué reducir una foto: la miniatura la hace una vez el navegador del equipo
 * (como la de la cara, C-FOTO-CONDUCTOR-MINIATURA) y la sube por la ruta hermana «…/miniatura». Hasta
 * que exista, «?mini=1» entrega el original: nunca una tarjeta vacía. No se escribe nada en la base.
 */
export const REGLA_MINI_DOC = TAMANOS_FOTO.tarjeta;

export const claveMiniDoc = (clave: string): string => `${clave}-m.webp`;

/** Lo que las rutas usan para responder una foto. */
export type FotoServida = Pick<R2ObjectBody, 'httpMetadata' | 'writeHttpMetadata'> & {
  body: BodyInit | null;
};

/**
 * La foto pedida: la miniatura si la piden y existe; si no, el original. El original en JPEG sale sin
 * su capa HDR (C-FOTO-HDR-SE-VE): mismo tamaño y mismos píxeles; lo guardado no se toca.
 */
export async function fotoPedida(
  bucket: R2Bucket | undefined,
  clave: string | null | undefined,
  quiereMini: boolean,
): Promise<FotoServida | null> {
  if (!bucket || !clave) return null;
  if (quiereMini) {
    const mini = await bucket.get(claveMiniDoc(clave));
    if (mini) return mini;
  }
  const original = await bucket.get(clave);
  if (original?.httpMetadata?.contentType !== 'image/jpeg') return original;
  const foto = original;
  return {
    body: sinCapaHdr(new Uint8Array(await foto.arrayBuffer())),
    httpMetadata: foto.httpMetadata,
    writeHttpMetadata: (h) => foto.writeHttpMetadata(h),
  };
}

/** `true` si la petición pide la miniatura. */
export const pideMini = (c: { req: { query: (n: string) => string | undefined } }): boolean =>
  c.req.query('mini') === '1';

/** Solo WebP, con el lado y el peso de una tarjeta. */
export function esMiniDoc(bytes: Uint8Array): boolean {
  const medidas = tipoReal(bytes) === 'image/webp' ? medidasWebp(bytes) : null;
  return Boolean(
    medidas &&
    Math.max(medidas.ancho, medidas.alto) <= REGLA_MINI_DOC.lado &&
    bytes.byteLength <= REGLA_MINI_DOC.maxBytes,
  );
}

/**
 * Guarda la miniatura de un documento que EXISTE. La clave sale siempre de la base (nunca del
 * navegador). Si ya había miniatura no se vuelve a escribir: una escritura por documento, una vez.
 */
export async function guardarMiniDoc(
  bucket: R2Bucket | undefined,
  clave: string | null | undefined,
  bytes: Uint8Array,
): Promise<{ ok: true; nueva: boolean }> {
  if (!bucket || !clave || !(await bucket.head(clave)))
    throw new ErrorDatos('No encontramos ese documento.', undefined, 404);
  if (!esMiniDoc(bytes)) throw new ErrorDatos('Esa miniatura no cumple las medidas.', 'foto', 422);
  const destino = claveMiniDoc(clave);
  if (await bucket.head(destino)) return { ok: true, nueva: false };
  await bucket.put(destino, bytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'private, no-store' },
  });
  return { ok: true, nueva: true };
}
