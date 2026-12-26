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

/**
 * El cierre de un trabajo que sigue en pantalla: el cobro y la calificación de un viaje o envío, o el
 * resumen de una ruta Flex. El servidor ya lo ve libre, pero vive solo en la memoria de la app: mientras
 * esté abierto, ni pantalla de actualizar, ni tarjeta, ni reinicio.
 */
export type Cierre = 'viaje' | 'ruta';
const cierres = new Set<Cierre>();
export function fijarCierreAbierto(cual: Cierre, abierto: boolean) {
  if (cierres.has(cual) === abierto) return;
  if (abierto) cierres.add(cual);
  else cierres.delete(cual);
  for (const f of oyentes) f();
  if (!abierto) revisarActualizacion();
}
export const hayCierreAbierto = () => cierres.size > 0;
export const useCierreAbierto = () =>
  useSyncExternalStore(suscribir, hayCierreAbierto, hayCierreAbierto);
