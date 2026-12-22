// Tipos de capturasPaquete.mjs (C-PAQUETE-LIVIANO), para las pruebas del panel.
export const RAIZ: string;
export const CARPETA_PUBLICA_DOCS: string;
export const CARPETA_ALMACEN: string;
export const DEL_RECORRIDO: RegExp;
export function capturasDeLaWeb(raiz?: string): Set<string>;
export function vaAlAlmacen(nombre: string, deLaWeb?: Set<string>): boolean;
