#!/usr/bin/env node
/**
 * C-MOTOCARGA (13 dic 2026): el dibujo plano de la motocarga (moto de tres ruedas con cajón de carga),
 * en el MISMO estilo que los vehículos de «Carga y mudanzas» (carga-pickup.png: gris carbón #2B2F36,
 * llantas negras con rin claro, luz roja atrás y luz amarilla adelante, fondo transparente, 256 × 152).
 * Dibujo propio en SVG, sin modelos de imagen ni costo. De lado, mirando a la derecha: el cajón atrás
 * sobre las dos ruedas traseras (se ven dos, una detrás de la otra) y adelante el frente de una moto
 * con su manubrio, su asiento y su rueda delantera.
 *
 * Uso: node scripts/marca/dibujar-motocarga.mjs
 * Salida: el mismo PNG en la app de clientes (fila de Carga) y en Driver (servicio y oferta).
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const CARBON = '#2B2F36';
const OSCURO = '#1A1D22';
const NEGRO = '#101010';
const RIN = '#C9CFD6';
const ROJO = '#F20D20';
const AMARILLO = '#F2C14E';

const rueda = (cx, cy, r) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${NEGRO}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.42}" fill="${RIN}"/>`;

export const SVG_MOTOCARGA = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="152" viewBox="0 0 256 152">
  <!-- rueda trasera del otro lado (se asoma detrás) -->
  ${rueda(70, 122, 20).replace(NEGRO, OSCURO)}
  <!-- cajón de carga -->
  <rect x="8" y="48" width="118" height="58" rx="5" fill="${CARBON}"/>
  <rect x="8" y="48" width="118" height="9" rx="4" fill="${NEGRO}"/>
  <rect x="20" y="66" width="94" height="4" rx="2" fill="${OSCURO}"/>
  <rect x="20" y="82" width="94" height="4" rx="2" fill="${OSCURO}"/>
  <rect x="8" y="78" width="7" height="14" rx="2" fill="${ROJO}"/>
  <!-- chasis bajo el cajón y hasta la moto -->
  <rect x="12" y="104" width="160" height="9" rx="4" fill="${OSCURO}"/>
  <!-- cuerpo de la moto: asiento, tanque y escudo de piernas -->
  <path d="M128 106 L128 84 Q128 76 136 76 L176 76 Q184 76 188 70 L200 52 L210 56 L196 92 L188 106 Z" fill="${CARBON}"/>
  <rect x="132" y="66" width="42" height="12" rx="6" fill="${NEGRO}"/>
  <!-- horquilla hasta el eje delantero -->
  <path d="M203 46 L211 44 L222 120 L213 122 Z" fill="${OSCURO}"/>
  <!-- manubrio y faro -->
  <rect x="190" y="38" width="28" height="7" rx="3.5" fill="${NEGRO}"/>
  <rect x="209" y="50" width="12" height="12" rx="5" fill="${AMARILLO}"/>
  <!-- guardabarro delantero -->
  <path d="M199 104 Q217 90 235 104" stroke="${CARBON}" stroke-width="7" fill="none" stroke-linecap="round"/>
  <!-- ruedas: trasera de este lado y delantera -->
  ${rueda(52, 122, 22)}
  ${rueda(217, 122, 22)}
</svg>`;

const DESTINOS = [
  'apps/cliente/assets/inicio-nuevo/carga-motocarga.png',
  'apps/repartidor/assets/carga/carga-motocarga.png',
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const png = await sharp(Buffer.from(SVG_MOTOCARGA)).png().toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- rutas fijas de este guion
  for (const d of DESTINOS) writeFileSync(d, png);
  console.log(DESTINOS.join('\n'));
}
