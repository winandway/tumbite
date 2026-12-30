// C-CERCA-ANTES-DE-PEDIR: los PNG de la moto y el carro libres del mapa, del mismo dibujo que la web
// (`packages/compartido/src/marcaCerca.ts`). Uso: node scripts/marca/generar-marcas-cerca.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { LADO_MARCA_CERCA, svgMarcaCerca } from '../../packages/compartido/src/marcaCerca.ts';

const destino = join(import.meta.dirname, '../../apps/cliente/assets/cerca');
mkdirSync(destino, { recursive: true });
for (const s of ['moto', 'carro', 'yo', 'destino'])
  for (const [sufijo, escala] of [
    ['', 1],
    ['@2x', 2],
    ['@3x', 3],
  ]) {
    const svg = Buffer.from(svgMarcaCerca(s, LADO_MARCA_CERCA * escala));
    await sharp(svg)
      .png({ compressionLevel: 9 })
      .toFile(join(destino, `${s}${sufijo}.png`));
  }
