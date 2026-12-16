import { api, pedir as pedirBase } from '../panel/api';

/**
 * C-GERENTE-DOS-ZONAS (8 dic 2026) — todos los países. La zona que el Gerente está mirando en su
 * panel. Cada pedido del panel la manda en `x-divoox-zona`; el servidor solo acepta una de SUS zonas
 * (si no, 403). `null` = su zona principal (la de su panel).
 */
export const CABECERA_ZONA = 'x-divoox-zona';
let zonaActual: string | null = null;

export function ponerZonaAgente(zona: string | null) {
  zonaActual = zona;
}

/** La zona que mira ahora (null = la principal). */
export const zonaAgenteActual = () => zonaActual;

export function pedir<T>(
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  ruta: string,
  cuerpo?: unknown,
  extra?: { cabeceras?: Record<string, string>; senal?: AbortSignal; zona?: string | null },
): Promise<T> {
  const zona = extra?.zona === undefined ? zonaActual : extra.zona;
  return pedirBase<T>(metodo, ruta, cuerpo, {
    senal: extra?.senal,
    cabeceras: { ...(extra?.cabeceras ?? {}), ...(zona ? { [CABECERA_ZONA]: zona } : {}) },
  });
}

/** Sube una foto del panel (captura de un pago, prueba de una promoción) con la zona que mira. */
export function subirFotoAgente<T>(foto: Blob, ruta: string): Promise<T> {
  return api.subirFotoCon<T>(foto, ruta, zonaActual ? { [CABECERA_ZONA]: zonaActual } : {});
}

/** Abre una foto del panel (la captura de un pago) con la zona que mira. */
export function verFotoAgente(ruta: string): Promise<string> {
  return api.verFoto(ruta, zonaActual ? { [CABECERA_ZONA]: zonaActual } : {});
}
