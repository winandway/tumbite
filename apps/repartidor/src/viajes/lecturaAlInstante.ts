import * as Location from 'expo-location';
import type { LecturaPaso } from '@tumbite/compartido';
import { lecturaDe } from './pasosSinSenal';

/** Lo más que se espera por la última lectura (en Android puede colgarse). */
const TOPE_MS = 1_500;

/**
 * C-PASO-GUARDADO-ANTES (23 dic 2026, T6): la última lectura que ya tiene el teléfono, de hace un minuto
 * como mucho, sin esperar al GPS. Es la que respalda el paso si la app se cierra antes de que el GPS
 * conteste.
 */
export async function lecturaAlInstante(): Promise<LecturaPaso | null> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<null>((ok) => {
    reloj = setTimeout(() => ok(null), TOPE_MS);
  });
  const p = await Promise.race([
    Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 100 }).catch(() => null),
    tope,
  ]);
  clearTimeout(reloj);
  return p ? lecturaDe(p) : null;
}
