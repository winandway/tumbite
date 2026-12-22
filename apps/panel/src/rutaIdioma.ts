import type { Idioma } from '@tumbite/compartido';

/**
 * El inglés es el idioma principal (regla de Richard, 13 oct 2026): las páginas públicas sin
 * prefijo están en inglés y la misma página en español vive bajo /es. El panel y las apps no
 * llevan prefijo: cambian de idioma solos. Candado C-INGLES-PRINCIPAL.
 */
const SIN_PREFIJO = /^\/(panel|app|driver|repartidor|datos|es|t)(\/|$|#|\?)/;

export const enEspanol = (ruta: string) => ruta === '/es' || ruta.startsWith('/es/');

/**
 * C-FLEX-DOCS-CHINO: la versión en chino simplificado existe SOLO en Docs (las guías de Divoox Flex),
 * bajo /zh/docs. Ninguna otra dirección lleva /zh.
 */
export const enChino = (ruta: string) => ruta === '/zh/docs' || ruta.startsWith('/zh/docs/');

/** /es/country/brazil → /country/brazil ; /es → / ; /zh/docs/business → /docs/business */
export const sinIdioma = (ruta: string) =>
  enEspanol(ruta) ? ruta.slice(3) || '/' : enChino(ruta) ? ruta.slice(3) : ruta;

/** La misma página en el idioma pedido: /country/brazil + es → /es/country/brazil */
export function conIdioma(ruta: string, idioma: Idioma): string {
  const base = sinIdioma(ruta);
  if (idioma !== 'es' || !base.startsWith('/') || SIN_PREFIJO.test(base)) return base;
  return base === '/' ? '/es' : `/es${base}`;
}
