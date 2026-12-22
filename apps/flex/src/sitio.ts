/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex es
 * software aparte, con su propio sitio. Habla con la API de divoox.com; la dirección llega al compilar
 * (VITE_DATOS_URL). Sin ella (dentro del panel general, en pruebas o en la computadora) se queda en el
 * mismo sitio.
 */
const entorno = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const limpio = (v: string | undefined) => (v ?? '').trim().replace(/\/$/, '');

/** Raíz de la API: «https://divoox.com» en el sitio aparte; vacía en el mismo sitio. */
export const DATOS = limpio(entorno.VITE_DATOS_URL);
/** El sitio principal de Divoox, para todo lo que no es el panel de empresas (Docs, la portada…). */
export const SITIO_PRINCIPAL = limpio(entorno.VITE_SITIO_PRINCIPAL) || DATOS;

/** ¿Esta página es del panel de empresas? Lo demás se abre en el sitio principal. */
export function esDelPanelFlex(ruta: string): boolean {
  const sinEs = ruta === '/es' ? '/' : ruta.startsWith('/es/') ? ruta.slice(3) : ruta;
  return sinEs === '/panel/business' || sinEs.startsWith('/panel/business/');
}
