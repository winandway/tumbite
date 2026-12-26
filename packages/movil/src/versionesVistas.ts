import { useSyncExternalStore } from 'react';
import type { VersionesTienda } from '@tumbite/compartido';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): lo que contestó el servidor sobre las versiones, compartido
 * entre la pantalla que no se cierra (en la raíz) y la tarjeta del Inicio de Driver: una sola consulta.
 */
let versiones: VersionesTienda | null = null;
const oyentes = new Set<() => void>();
export function fijarVersiones(v: VersionesTienda) {
  versiones = v;
  for (const f of oyentes) f();
}
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
const leer = () => versiones;
export const useVersionesTienda = () => useSyncExternalStore(suscribir, leer, leer);

const revisores = new Set<() => void>();
/** Se conectó, se desconectó o el servidor pidió actualizar: que la raíz lo vuelva a mirar ahora. */
export function revisarActualizacion() {
  for (const f of revisores) f();
}
export function alRevisarActualizacion(f: () => void): () => void {
  revisores.add(f);
  return () => void revisores.delete(f);
}
