import { pedir } from './api';

/**
 * C-RESUMEN-RAPIDO (30 nov 2026, Richard: «el Resumen queda en blanco 5 o 6 segundos»). Todos los
 * países. Dos ayudas para que una pantalla de números se vea al instante:
 *
 * 1. `precargar(ruta)`: pide los datos apenas se sabe quién entró, sin esperar a que la pantalla se
 *    dibuje. La pantalla los toma con `tomarPrecarga(ruta)` (si ya llegaron, no vuelve a pedirlos).
 * 2. `guardado` / `guardar`: los últimos números de esta pestaña. Se muestran mientras llegan los
 *    nuevos (los grandes hacen lo mismo) y se reemplazan en cuanto llegan. Son de UNA cuenta:
 *    `fijarDueno` borra los de otra cuenta, y salir los borra todos.
 */
const enVuelo = new Map<string, Promise<unknown>>();
const PREFIJO = 'divoox-rapido:';
const VIGENCIA_MS = 15 * 60_000;

export function precargar(ruta: string): void {
  if (enVuelo.has(ruta)) return;
  const p = pedir<unknown>('GET', ruta);
  // Si nadie la toma, el error no queda suelto; quien la tome recibe el mismo error.
  p.catch(() => undefined);
  enVuelo.set(ruta, p);
  setTimeout(() => enVuelo.delete(ruta), 20_000);
}

export function tomarPrecarga<T>(ruta: string): Promise<T> {
  const p = enVuelo.get(ruta) as Promise<T> | undefined;
  enVuelo.delete(ruta);
  return p ?? pedir<T>('GET', ruta);
}

function almacen(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function guardado<T>(ruta: string): T | null {
  try {
    const x = almacen()?.getItem(PREFIJO + ruta);
    if (!x) return null;
    const { en, valor } = JSON.parse(x) as { en: number; valor: T };
    return Date.now() - en < VIGENCIA_MS ? valor : null;
  } catch {
    return null;
  }
}

export function guardar(ruta: string, valor: unknown): void {
  try {
    almacen()?.setItem(PREFIJO + ruta, JSON.stringify({ en: Date.now(), valor }));
  } catch {
    // Sin espacio o sin almacenamiento: la pantalla funciona igual, solo sin el atajo.
  }
}

export function borrarGuardados(): void {
  const a = almacen();
  if (!a) return;
  try {
    for (const k of Object.keys(a)) if (k.startsWith(PREFIJO)) a.removeItem(k);
  } catch {
    // Nada que borrar.
  }
}

/** Los guardados son de una sola cuenta: si entra otra, se borran. */
export function fijarDueno(usuarioId: string): void {
  const a = almacen();
  if (!a) return;
  try {
    if (a.getItem(`${PREFIJO}dueno`) !== usuarioId) {
      borrarGuardados();
      a.setItem(`${PREFIJO}dueno`, usuarioId);
    }
  } catch {
    // Sin almacenamiento: no hay guardados que cuidar.
  }
}

/** ¿Esta dirección es la portada del panel del superadmin (donde vive el Resumen)? */
export function esPortadaPanel(ruta: string): boolean {
  const partes = ruta.split('/').filter(Boolean);
  return partes[0] === 'panel' && partes.length <= 2;
}

/** Lo que pide el Resumen del superadmin, todo a la vez. */
export const RUTAS_RESUMEN = [
  '/datos/admin/resumen',
  '/datos/admin/tablero',
  '/datos/admin/conciliacion',
] as const;
