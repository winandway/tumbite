import { useEffect, useSyncExternalStore } from 'react';

/**
 * C-AVISO-ARRANQUE-FRIO (26 dic 2026) — todos los países. Lo que no deja usar la app hasta resolverlo: la
 * versión obligatoria y la pantalla que explica los permisos. Mientras una esté puesta, la página que
 * pidió abrir un aviso espera guardada (`VisorPaginas`) y sale al quitarse.
 */
export type Bloqueo = 'version' | 'permisos';
const puestos = new Set<Bloqueo>();
const oyentes = new Set<() => void>();
function fijar(cual: Bloqueo, puesto: boolean) {
  if (puestos.has(cual) === puesto) return;
  if (puesto) puestos.add(cual);
  else puestos.delete(cual);
  for (const f of oyentes) f();
}

/** Lo llama la pantalla que bloquea; al desmontarse se suelta solo. */
export function usePublicarBloqueo(cual: Bloqueo, puesto: boolean) {
  useEffect(() => {
    fijar(cual, puesto);
    return () => fijar(cual, false);
  }, [cual, puesto]);
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
const hay = () => puestos.size > 0;
export const useHayBloqueo = () => useSyncExternalStore(suscribir, hay, hay);
