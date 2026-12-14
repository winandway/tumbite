import { type Idioma, esIdioma } from './idiomas';

/**
 * C-PANEL-EN-IDIOMA-DE-LA-APP (13 dic 2026) — todos los países · las tres apps y el panel. La página
 * del panel que abre una app (Configuración, Ganancias, Mi equipo…) llega con el idioma de la app en
 * la dirección («?idioma=en»). Antes el panel seguía al teléfono: con la app en inglés y el teléfono
 * en español, la Configuración salía en español (lo vio Gerencia en el video para Apple).
 */
export const PARAMETRO_IDIOMA = 'idioma';

/** La ruta del panel con el idioma de la app; si ya traía uno, se cambia (nunca se repite). */
export function panelEnIdioma(ruta: string, idioma: Idioma): string {
  const corte = ruta.indexOf('?');
  const camino = corte < 0 ? ruta : ruta.slice(0, corte);
  const resto = (corte < 0 ? '' : ruta.slice(corte + 1))
    .split('&')
    .filter((p) => p !== '' && p.split('=')[0] !== PARAMETRO_IDIOMA);
  return `${camino}?${[...resto, `${PARAMETRO_IDIOMA}=${idioma}`].join('&')}`;
}

/** El idioma que trae la dirección del panel («?…&idioma=en»), o null si no trae uno válido. */
export function idiomaDeDireccion(busqueda: string): Idioma | null {
  const valor = new URLSearchParams(busqueda).get(PARAMETRO_IDIOMA);
  return esIdioma(valor) ? valor : null;
}
