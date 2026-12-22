import type { IdiomaFlex } from '@tumbite/compartido';
import { conIdioma, enChino, sinIdioma } from './rutaIdioma';

/**
 * C-FLEX-DOCS-CHINO (22 dic 2026, Richard por Gerencia) — todos los países. Las guías públicas de
 * Divoox Flex salen también en chino mandarín simplificado, porque el primer cliente de Flex es una
 * importadora de China. Solo Flex: el resto de Docs sigue en inglés y español.
 *
 * La versión china vive bajo /zh/docs, con las MISMAS palabras en inglés que /docs y /es/docs
 * (/zh/docs/business/flex-api). Esta pieza es liviana a propósito (sin los textos de las guías): la
 * usan los enlaces de todo el sitio y el panel de empresas, que no puede llevar nada de Docs.
 */
export const IDS_GUIAS_FLEX_ZH = [
  'flex-recipient-location',
  'flex-cash-on-delivery',
  'flex-pickup-point',
  'flex-tracking',
  'flex-routes',
  'flex-ship-from-china',
  'flex-open-blocks',
  'flex-sorting',
  'flex-operations',
  'flex-wallet',
  'flex-panel-tour',
  'flex-getting-started',
  'flex-company-and-team',
  'flex-import-and-labels',
  'flex-api',
  'flex-export-spreadsheet',
  'flex-wallet-local-topup',
  'flex-import-excel',
  'flex-route-distance-and-navigation',
  'flex-tracking-page',
] as const;

/** La sección de Docs donde viven las guías de Flex (la única que tiene chino). */
export const SECCION_FLEX = 'business';

const GUIAS = new Set<string>(IDS_GUIAS_FLEX_ZH);

/** La guía de Flex de una dirección de Docs sin idioma (/docs/business/flex-api o /docs/flex-api). */
function guiaDe(ruta: string): string | null {
  const partes = ruta.replace(/\/+$/, '').split('/');
  if (partes[1] !== 'docs') return null;
  const guia =
    partes.length === 4 && partes[2] === SECCION_FLEX
      ? partes[3]
      : partes.length === 3
        ? partes[2]
        : null;
  return guia && GUIAS.has(guia) ? guia : null;
}

/** Es una guía pública de Divoox Flex (la que ofrece el chino en el selector de idioma). */
export const esGuiaFlex = (rutaSinIdioma: string) => guiaDe(rutaSinIdioma) !== null;

/**
 * Las direcciones de Docs (sin idioma) que existen en chino: el inicio de Docs (que en chino muestra
 * solo Flex), la sección de empresas y cada guía de Flex.
 */
export function tieneChino(rutaSinIdioma: string): boolean {
  const r = rutaSinIdioma.replace(/\/+$/, '') || '/';
  return r === '/docs' || r === `/docs/${SECCION_FLEX}` || esGuiaFlex(r);
}

/** Todas las direcciones en chino, en el orden del índice (para prearmar y para el mapa del sitio). */
export const RUTAS_DOCS_CHINO: readonly string[] = [
  '/docs',
  `/docs/${SECCION_FLEX}`,
  ...IDS_GUIAS_FLEX_ZH.map((g) => `/docs/${SECCION_FLEX}/${g}`),
];

/**
 * La misma página de Docs en el idioma pedido. El chino solo existe donde `tieneChino`; si no, se
 * queda en inglés. /docs/business/flex-api + zh → /zh/docs/business/flex-api.
 */
export function enIdiomaDocs(ruta: string, idioma: IdiomaFlex): string {
  const base = sinIdioma(ruta);
  if (idioma === 'zh') return tieneChino(base) ? `/zh${base}` : base;
  return conIdioma(base, idioma);
}

/**
 * Un enlace interno visto desde la página en la que se está: en la versión china, lo que tiene chino
 * sigue en chino y lo demás va en inglés; en la española, en español (C-INGLES-PRINCIPAL).
 */
export function enlaceDesde(paginaActual: string, a: string): string {
  if (enChino(paginaActual)) return a.startsWith('/') && tieneChino(a) ? `/zh${a}` : a;
  return paginaActual === '/es' || paginaActual.startsWith('/es/') ? conIdioma(a, 'es') : a;
}
