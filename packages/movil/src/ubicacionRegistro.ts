import type { LugarCuenta } from '@tumbite/compartido';

/**
 * C-TELEFONO-AL-REGISTRARSE (4 dic 2026, Richard): «Dónde vives» se puede llenar con la ubicación
 * del teléfono, para que la cuenta no quede sin ciudad. La app del cliente registra aquí su lector
 * (usa expo-location y el catálogo de lugares); las demás apps no lo registran y el botón no sale.
 *
 * Es un registro, no un import: la pieza compartida no depende de expo-location, que la app del
 * restaurante no tiene.
 */
export type DetectorDeLugar = () => Promise<LugarCuenta | null>;

let detector: DetectorDeLugar | null = null;

/** La app que sabe leer su ubicación registra su lector (una vez, al arrancar). */
export function fijarDetectorDeLugar(fn: DetectorDeLugar | null) {
  detector = fn;
}

/** ¿Esta app puede leer la ciudad desde la ubicación? (si no, el selector no muestra el botón). */
export function hayDetectorDeLugar() {
  return Boolean(detector);
}

/**
 * La ciudad del catálogo más cercana al teléfono, o null si no hay permiso, no hay señal, el punto
 * está lejos de todo pueblo o la app no registró su lector. Nunca lanza: el selector sigue a mano.
 */
export async function lugarPorUbicacionDelTelefono(): Promise<LugarCuenta | null> {
  if (!detector) return null;
  try {
    return await detector();
  } catch (e) {
    console.warn('ubicación: no se pudo leer la ciudad del registro', e);
    return null;
  }
}
