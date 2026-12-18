// C-MARCA-DE-AGUA (17 dic 2026): el isotipo de la marca de agua de las apps, desde el vector
// aprobado (identidad-divoox/Divoox_Vectoriales/05_Isotipo_GPS_Fondo_Claro.svg), tal cual: no se
// redibuja, no se inclina ni se deforma; solo se encaja centrado en un cuadro transparente.
// La web usa directamente /marca/divoox-isotipo.svg (generado por generar-identidad.mjs).
// Uso: node scripts/marca/generar-marca-agua.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SVG = readFileSync(
  join(RAIZ, 'identidad-divoox/Divoox_Vectoriales/05_Isotipo_GPS_Fondo_Claro.svg'),
  'utf8',
);
const LADO = 144; // 4 veces el lado en pantalla (36 puntos): nítido en celulares de 3x.
const SALIDA = join(RAIZ, 'packages/movil/assets/marca/isotipo-marca-agua.png');

const navegador = await chromium.launch();
const p = await navegador.newPage({ viewport: { width: LADO, height: LADO } });
const datos = `data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`;
await p.setContent(`<html><body style="margin:0;background:transparent">
  <img src="${datos}" style="width:${LADO}px;height:${LADO}px;object-fit:contain;display:block">
</body></html>`);
await p.waitForTimeout(150);
mkdirSync(dirname(SALIDA), { recursive: true });
await p.screenshot({ path: SALIDA, omitBackground: true });
await navegador.close();
console.log(`marca de agua generada: ${SALIDA}`);
