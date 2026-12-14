#!/usr/bin/env node
/**
 * C-CARGA-REFRIGERADA (13 dic 2026): el dibujo plano del camión refrigerado, en el MISMO estilo que
 * los vehículos de «Carga y mudanzas» (carga-cava.png: caja grande atrás, cabina adelante mirando a la
 * derecha, gris carbón #2B2F36, llantas negras con rin claro, luz roja atrás y amarilla adelante, fondo
 * transparente, 256 × 152). Lo que lo distingue de la cava seca: la caja es lisa y clara (aislada) y
 * lleva la unidad de frío arriba, en el frente de la caja, sobre la cabina, como los camiones de
 * verdad. Dibujo propio en SVG, sin modelos de imagen ni costo.
 *
 * Uso: node scripts/marca/dibujar-refrigerado.mjs
 * Salida: el mismo PNG en la app de clientes (fila de Carga) y en Driver (registro y oferta).
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const CARBON = '#2B2F36';
const OSCURO = '#1A1D22';
const NEGRO = '#101010';
const RIN = '#C9CFD6';
const CAJA = '#E6E9ED';
const BORDE = '#B8BEC6';
const ROJO = '#F20D20';
const AMARILLO = '#F2C14E';
const VIDRIO = '#DCE3EA';

const rueda = (cx, cy, r) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${NEGRO}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.42}" fill="${RIN}"/>`;

export const SVG_REFRIGERADO = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="152" viewBox="0 0 256 152">
  <!-- chasis -->
  <rect x="10" y="100" width="232" height="9" rx="4" fill="${OSCURO}"/>
  <!-- caja aislada (clara y lisa) -->
  <rect x="8" y="20" width="150" height="82" rx="6" fill="${CAJA}" stroke="${BORDE}" stroke-width="2"/>
  <rect x="8" y="94" width="150" height="8" rx="3" fill="${BORDE}"/>
  <!-- puertas traseras y su cierre -->
  <rect x="14" y="28" width="2.5" height="64" fill="${BORDE}"/>
  <rect x="8" y="76" width="7" height="14" rx="2" fill="${ROJO}"/>
  <!-- unidad de frío arriba, en el frente de la caja -->
  <rect x="138" y="8" width="30" height="26" rx="4" fill="${CARBON}"/>
  <rect x="143" y="14" width="20" height="3" rx="1.5" fill="${OSCURO}"/>
  <rect x="143" y="20" width="20" height="3" rx="1.5" fill="${OSCURO}"/>
  <rect x="143" y="26" width="20" height="3" rx="1.5" fill="${OSCURO}"/>
  <!-- cabina -->
  <path d="M162 46 L210 46 Q216 46 220 52 L240 80 Q244 86 244 92 L244 104 L162 104 Z" fill="${CARBON}"/>
  <path d="M172 54 L206 54 Q210 54 213 58 L226 78 L172 78 Z" fill="${VIDRIO}"/>
  <rect x="234" y="86" width="10" height="7" rx="2" fill="${AMARILLO}"/>
  <!-- ruedas -->
  ${rueda(52, 118, 22)}
  ${rueda(210, 118, 22)}
</svg>`;

const DESTINOS = [
  'apps/cliente/assets/inicio-nuevo/carga-refrigerado.png',
  'apps/repartidor/assets/carga/carga-refrigerado.png',
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const png = await sharp(Buffer.from(SVG_REFRIGERADO)).png().toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- rutas fijas de este guion
  for (const d of DESTINOS) writeFileSync(d, png);
  console.log(DESTINOS.join('\n'));
}
