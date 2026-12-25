import { TAMANOS_FOTO } from '@tumbite/compartido';
import { api } from './api';
import { puenteAdminEncendido } from './puenteAdmin';
import { tarjetaWebp } from './SubirFoto';

/**
 * C-FICHA-MINIATURAS (25 dic 2026, Richard: «Sí, miniaturas») — todos los países.
 *
 * La tarjeta de un documento en la ficha pide «?mini=1»: una copia WebP de 640 px en vez del original
 * de hasta 2,4 MB. El original no cambia y es lo que abre la lupa o el enlace (C-LECTOR-PAPELES).
 *
 * Mientras un documento no tiene su copia, el servidor entrega el original. Esta pieza lo nota por el
 * tamaño de lo que llegó, hace la copia en el navegador del equipo y la sube UNA vez a la ruta hermana
 * «…/miniatura». La próxima persona que abra la ficha ya recibe la liviana. En el panel de un Gerente
 * (puente) solo se lee: la copia la deja el equipo.
 */

/** Las cuatro rutas de documentos que saben de miniaturas. Lo demás se pinta tal cual. */
const RUTA_DOC =
  /\/admin\/(kyc\/[^/?]+\/foto\/(?!selfie)[^/?]+|verificacion\/[^/?]+\/foto\/[^/?]+|papeles-conductor\/[^/?]+\/archivo|vehiculos\/[^/?]+\/documentos\/[^/?]+\/archivo)$/;

/** La dirección de la copia liviana; si la foto no es un documento de esas rutas, la misma. */
export function rutaMiniDoc(url: string): string {
  return RUTA_DOC.test(url) ? `${url}?mini=1` : url;
}

/** Adónde se sube la copia de ese documento, o null si no le corresponde. */
export function rutaSubirMiniDoc(url: string): string | null {
  if (!RUTA_DOC.test(url)) return null;
  return url.endsWith('/archivo')
    ? `${url.slice(0, -'/archivo'.length)}/miniatura`
    : `${url}/miniatura`;
}

/** ¿Lo que llegó es el original? (la copia nunca pasa del lado de una tarjeta). */
export function llegoElOriginal(ancho: number, alto: number): boolean {
  return Math.max(ancho, alto) > TAMANOS_FOTO.tarjeta.lado;
}

const intentadas = new Set<string>();

/**
 * Hace y sube la copia una vez por documento y por pestaña, a partir de la foto que YA llegó a la
 * tarjeta (no se vuelve a bajar el original). Nunca estorba la ficha si falla.
 */
export async function dejarMiniDoc(url: string, foto: HTMLImageElement): Promise<boolean> {
  const destino = rutaSubirMiniDoc(url);
  if (!destino || intentadas.has(url) || puenteAdminEncendido()) return false;
  intentadas.add(url);
  try {
    const mini = await tarjetaWebp(foto);
    if (!mini) return false;
    await api.subirFoto(mini, destino);
    return true;
  } catch (e) {
    console.error('ficha: copia liviana de un documento', e);
    return false;
  }
}

export function FotoMiniDoc({
  url,
  alt,
  className,
}: {
  url: string;
  alt: string;
  className?: string;
}) {
  return (
    <img
      className={className}
      src={rutaMiniDoc(url)}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={(e) => {
        const img = e.currentTarget;
        if (llegoElOriginal(img.naturalWidth, img.naturalHeight)) void dejarMiniDoc(url, img);
      }}
    />
  );
}
