import { useSyncExternalStore } from 'react';

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, carrera de Richard en Novi sin internet) — todos los países.
 * Si Driver tiene red o no, según el último envío de la ubicación (que sale cada pocos segundos con
 * trabajo activo): un envío que no llega al servidor es «sin red»; cualquier respuesta del servidor es
 * «con red». Con esto el conductor ve «Sin conexión…» mientras maneja sin internet, no solo después de
 * guardar un paso. Pieza sin dependencias: la usan la tarea de ubicación y la pantalla del viaje.
 */
let sinRed = false;
const oyentes = new Set<() => void>();

export function marcarRed(hay: boolean) {
  if (sinRed === !hay) return;
  sinRed = !hay;
  for (const f of oyentes) f();
}

export const estaSinRed = () => sinRed;

export function alCambiarRed(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/** En pantalla: true mientras el último envío no llegó al servidor. */
export const useSinRed = () => useSyncExternalStore(alCambiarRed, estaSinRed, estaSinRed);
