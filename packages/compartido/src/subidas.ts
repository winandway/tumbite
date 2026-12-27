import { ErrorApi } from './api';

/**
 * Archivos que faltan por subir. Cada uno lleva su marca desde que se elige: si la señal se cae a mitad, se
 * reintenta con la misma y el servidor no lo repite (C-CAMIONES-GALERIA y C-CAMIONES-DOCUMENTOS).
 */
export type PorSubir = { uri: string; subida: string };

export const marcaDeSubida = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;

/**
 * Los sube uno por uno y dice cuáles quedaron. Uno que el servidor no acepta se salta; si se cae la señal,
 * se para ahí y los demás quedan para reintentar.
 */
export async function subirEnFila<T extends PorSubir>(
  archivos: readonly T[],
  subir: (a: T) => Promise<unknown>,
  alSubir: (n: number) => void = () => undefined,
): Promise<{ faltan: T[]; error: unknown }> {
  let error: unknown = null;
  for (const [i, a] of archivos.entries()) {
    alSubir(i + 1);
    try {
      await subir(a);
    } catch (x) {
      error = x;
      const rechazado = x instanceof ErrorApi && x.estado >= 400 && x.estado < 500;
      if (!rechazado || x.estado === 401) return { faltan: archivos.slice(i), error };
      // Ya no cabe otro: los que siguen tampoco entran.
      if (x.estado === 409) return { faltan: [], error };
    }
  }
  return { faltan: [], error };
}
