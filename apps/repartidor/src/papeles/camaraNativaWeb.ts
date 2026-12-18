import {
  CALIDAD_FOTO_DOCUMENTO,
  LADO_FOTO_DOCUMENTO,
  type PasoVerificacion,
} from '@tumbite/compartido';

/**
 * C-CAMARA-WEB-NATIVA (29 nov 2026, orden de Richard, caso de un conductor del piloto el 28 nov) —
 * todos los países. En Divoox Driver abierta en el NAVEGADOR de un celular (sin la app), la cámara en
 * vivo de la página (`expo-camera`, que en la web es `getUserMedia`) pedía un permiso que en muchos
 * teléfonos se quedaba colgado o sacaba a la persona sin explicar nada.
 *
 * Aquí, en el celular con navegador, cada foto de verificación abre la CÁMARA DEL TELÉFONO con
 * «Tomar foto» (`accept="image/*"` + `capture`: «user» para la cara y «environment» para los
 * papeles). Safari de iPhone y Chrome de Android abren su cámara directo, sin pedir permisos a la
 * página. La foto cuenta como tomada en vivo (C-PAPELES-SOLO-CAMARA) y sube con `origen=camara`.
 * Nunca se ofrece la puerta de los archivos.
 *
 * Límite conocido: algunos navegadores de Android ignoran `capture` y muestran su propio menú (con
 * la galería). No hay forma de impedirlo desde la página; la segunda barrera es la comprobación
 * automática de foto de otra foto y la revisión de una persona del equipo.
 *
 * En la computadora no se usa: ahí `capture` se ignora y abriría los archivos, así que sigue la
 * cámara web con marco (`CamaraConMarco`).
 */

export type SistemaWeb = 'android' | 'ios' | 'otro';

/** Qué cámara pide cada paso: la de adelante para la cara, la de atrás para los papeles. */
export const capturaDePaso = (paso: PasoVerificacion): 'user' | 'environment' =>
  paso === 'cara' ? 'user' : 'environment';

/** El sistema del celular, leído del navegador (solo para el mensaje amable de Android). */
export function sistemaDelNavegador(ua: string, toque = 0): SistemaWeb {
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  // El iPad nuevo se presenta como Mac, pero tiene pantalla táctil.
  if (/macintosh/i.test(ua) && toque > 1) return 'ios';
  return 'otro';
}

export function sistemaWeb(): SistemaWeb {
  if (typeof navigator === 'undefined') return 'otro';
  return sistemaDelNavegador(navigator.userAgent ?? '', navigator.maxTouchPoints ?? 0);
}

/** ¿Driver está abierta en el navegador de un celular o una tableta (dedo como puntero)? */
export function usaCamaraNativaWeb(): boolean {
  // En la app nativa no hay `document`: ahí sigue la cámara con marco.
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const toque =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return toque || sistemaWeb() !== 'otro';
}

// C-LECTOR-PAPELES: la foto de un papel nunca baja de la calidad de documento.
const LADO_MAXIMO = LADO_FOTO_DOCUMENTO;

/** Achica la foto y la pasa a JPEG (las del teléfono pesan varios megas). Si no se puede, la original. */
async function achicar(archivo: File): Promise<string> {
  const original = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falla) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falla(new Error('imagen ilegible'));
      i.src = original;
    });
    const ancho = img.naturalWidth || img.width;
    const alto = img.naturalHeight || img.height;
    if (!ancho || !alto) return original;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    const ctx = lienzo.getContext('2d');
    if (!ctx) return original;
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) =>
      lienzo.toBlob(ok, 'image/jpeg', CALIDAD_FOTO_DOCUMENTO),
    );
    if (!blob) return original;
    URL.revokeObjectURL(original);
    return URL.createObjectURL(blob);
  } catch {
    // La foto que no se pudo achicar sube tal cual (el servidor la acepta igual).
    return original;
  }
}

/**
 * Abre la cámara del teléfono. Tiene que llamarse DENTRO del toque de «Tomar foto» (el navegador
 * solo abre la cámara si viene de un toque). Devuelve la foto, o null si la persona volvió sin
 * tomarla. Si el navegador no deja abrir la cámara, lanza un error.
 */
export function tomarConCamaraNativa(paso: PasoVerificacion): Promise<{ uri: string } | null> {
  return new Promise((ok, falla) => {
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = 'image/*';
    campo.setAttribute('capture', capturaDePaso(paso));
    campo.setAttribute('data-testid', 'papeles-camara-nativa');
    Object.assign(campo.style, {
      position: 'fixed',
      left: '-9999px',
      width: '1px',
      height: '1px',
      opacity: '0',
    });
    let terminado = false;
    const fin = (r: { uri: string } | null, error?: Error) => {
      if (terminado) return;
      terminado = true;
      window.removeEventListener('focus', alVolver);
      campo.remove();
      if (error) falla(error);
      else ok(r);
    };
    // Si vuelve sin foto (algunos navegadores no avisan «cancel»), se cierra al recuperar el foco.
    const alVolver = () => {
      setTimeout(() => {
        if (!campo.files?.length) fin(null);
      }, 1500);
    };
    campo.addEventListener('change', () => {
      const archivo = campo.files?.[0];
      if (!archivo) return fin(null);
      void achicar(archivo).then(
        (uri) => fin({ uri }),
        (x: unknown) => fin(null, x instanceof Error ? x : new Error(String(x))),
      );
    });
    campo.addEventListener('cancel', () => fin(null));
    document.body.appendChild(campo);
    window.addEventListener('focus', alVolver);
    try {
      campo.click();
    } catch (x) {
      fin(null, x instanceof Error ? x : new Error(String(x)));
    }
  });
}
