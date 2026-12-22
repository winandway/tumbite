import { createContext } from 'react';

/**
 * C-DOMINIO-DIVISIONES: la ayuda interna «?» es del equipo de Divoox (superadmin) y nunca va en el
 * panel de empresas, que es software aparte. Su armado cambia apps/panel/src/panel/AyudaAqui.tsx por
 * esta pieza vacía (misma forma, nada adentro).
 */
export const BaseAyudaInterna = createContext<string | null>(null);
export const cargarAyuda = (): Promise<never[]> => Promise.resolve([]);
export const olvidarAyuda = () => undefined;
export function AyudaAqui() {
  return null;
}
