import type { ServicioCerca } from './cerca';

/**
 * C-CERCA-ANTES-DE-PEDIR: el dibujo de una moto o un carro libre en el mapa (disco blanco con borde
 * negro, el del diseño aprobado). La web lo usa como dirección de imagen; el teléfono, los PNG de
 * `apps/cliente/assets/cerca`, generados de aquí con `node scripts/marca/generar-marcas-cerca.mjs`.
 */
export const LADO_MARCA_CERCA = 30;

const DISCO = '<circle cx="20" cy="20" r="19" fill="#fff" stroke="#101010" stroke-width="1.5"/>';
const MOTO =
  '<g fill="none" stroke="#101010" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11.5" cy="25" r="4.4"/><circle cx="28.5" cy="25" r="4.4"/><path d="M11.5 25l5-7h7l5 7M16.5 18h-4M23.5 18l-2-5h4"/><path d="M17 24h6l1.5-5"/></g>';
const CARRO =
  '<path d="M9 25v-5l3-1 3-6h10l3 6 3 1v5z" fill="#101010"/><path d="M15.5 18l1.5-3h6l1.5 3z" fill="#fff"/><circle cx="14" cy="26" r="3" fill="#101010" stroke="#fff"/><circle cx="26" cy="26" r="3" fill="#101010" stroke="#fff"/>';

// Tú: el punto rojo con su halo. A dónde vas: el cuadrado rojo de la casilla del destino.
const YO =
  '<circle cx="20" cy="20" r="19" fill="#F20D20" fill-opacity=".15"/><circle cx="20" cy="20" r="10.5" fill="#F20D20" stroke="#fff" stroke-width="3.5"/>';
const DESTINO =
  '<rect x="9" y="9" width="22" height="22" rx="5" fill="#F20D20" stroke="#fff" stroke-width="3.5"/>';

export type MarcaCerca = ServicioCerca | 'yo' | 'destino';
const DIBUJOS = new Map<MarcaCerca, string>([
  ['moto', DISCO + MOTO],
  ['carro', DISCO + CARRO],
  ['yo', YO],
  ['destino', DESTINO],
]);

export const svgMarcaCerca = (m: MarcaCerca, lado: number = LADO_MARCA_CERCA): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 40 40">${DIBUJOS.get(m) ?? ''}</svg>`;

export const urlMarcaCerca = (m: MarcaCerca): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarcaCerca(m))}`;
