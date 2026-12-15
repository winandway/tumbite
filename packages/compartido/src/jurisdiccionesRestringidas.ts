/**
 * C-SIN-JURISDICCIONES-RESTRINGIDAS (15 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Stripe pidió sacar toda referencia a Cuba del sitio (política de negocios restringidos) en una
 * revisión de la cuenta de cobros: si no se responde, pueden cerrarla. Divoox nunca operó en Cuba (0 zonas)
 * y no opera en ninguna jurisdicción sancionada. Esta es la lista única de lo que NO puede aparecer como
 * país o ciudad de cobertura ni en el mapa del sitio, los selectores de país o el registro de países:
 * Cuba, Irán, Corea del Norte, Siria y las regiones de Crimea, Donetsk y Luhansk.
 *
 * NO es esta lista: «Comida cubana» / Cuban food (un tipo de cocina de un restaurante) ni el nombre del
 * país que solo sirve para mostrar nombres de países.
 */
export const CODIGOS_RESTRINGIDOS: readonly string[] = ['CU', 'IR', 'KP', 'SY'];

/** Direcciones /country/<slug> restringidas (en el idioma del sitio: inglés, con su versión /es/). */
export const PAISES_RESTRINGIDOS: readonly string[] = [
  'cuba',
  'iran',
  'north-korea',
  'korea-del-norte',
  'syria',
  'siria',
  'crimea',
  'donetsk',
  'luhansk',
  'lugansk',
];

/** Direcciones /city/<slug> de ciudades de esas jurisdicciones. */
export const CIUDADES_RESTRINGIDAS: readonly string[] = [
  'la-habana',
  'havana',
  'santiago-de-cuba',
  'camaguey',
  'tehran',
  'teheran',
  'pyongyang',
  'damascus',
  'damasco',
  'aleppo',
  'alepo',
  'sevastopol',
  'simferopol',
  'donetsk',
  'luhansk',
];

const RUTA_LUGAR = /^(?:\/es)?\/(country|city)\/([^/]+?)(?:\.html)?\/?$/i;

/**
 * ¿Esta dirección del sitio es la página de una jurisdicción restringida? Con o sin /es/, con o sin barra
 * final o «.html», en mayúsculas o minúsculas. El servidor la responde 410: ya no existe.
 */
export function esRutaRestringida(ruta: string): boolean {
  let limpia = ruta;
  try {
    limpia = decodeURIComponent(ruta);
  } catch {
    /* una dirección mal escapada se mira tal cual */
  }
  const m = RUTA_LUGAR.exec(limpia);
  if (!m) return false;
  const slug = (m[2] ?? '').toLowerCase();
  return (m[1]!.toLowerCase() === 'country' ? PAISES_RESTRINGIDOS : CIUDADES_RESTRINGIDAS).includes(
    slug,
  );
}
