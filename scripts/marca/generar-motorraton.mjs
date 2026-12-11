#!/usr/bin/env node
/**
 * C-MOTORRATON (9 dic 2026): la imagen de la tarjeta «Motorratón» de «Agrega tu vehículo» en Driver,
 * en el estilo de la flota de marca (como `flota-moto.webp`: vehículo realista blanco con detalles
 * rojo Divoox, de lado, fondo transparente). Una moto pequeña tipo scooter SIN cajón ni conductor,
 * para distinguirla de la moto de reparto. SOLO con el modelo barato aprobado: Seedream 4 en fal.ai
 * (unos 3 centavos por imagen); nunca un modelo caro, ni como respaldo. El fondo se quita con
 * BiRefNet. Llave: ~/.config/tumbite/fal-key.
 *
 * Uso: node scripts/marca/generar-motorraton.mjs
 * Salida: apps/repartidor/assets/driver/flota-motorraton.webp (alto 120, como la de la moto).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const MODELO = 'fal-ai/bytedance/seedream/v4/text-to-image';
const PERMITIDOS = new Set([MODELO, 'fal-ai/birefnet']);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija de la llave en la máquina
const LLAVE = readFileSync(join(homedir(), '.config/tumbite/fal-key'), 'utf8').trim();
const DESTINO = 'apps/repartidor/assets/driver/flota-motorraton.webp';

const PROMPT =
  'a small 110cc step-through scooter motorcycle, compact urban moped with small wheels and a flat floorboard, side view facing right, single isolated vehicle, no rider, no person, no box, no luggage, realistic product render, soft studio light, glossy white body panels with bright red (#F20D20) accents, black seat and black tires, clean modern brand illustration, centered with margin, plain pure white background, no text, no letters, no logos, no brand marks';

async function fal(modelo, cuerpo) {
  if (!PERMITIDOS.has(modelo)) throw new Error(`modelo no aprobado: ${modelo}`);
  const r = await fetch(`https://fal.run/${modelo}`, {
    method: 'POST',
    headers: { Authorization: `Key ${LLAVE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${modelo}: ${r.status} ${await r.text()}`);
  return r.json();
}

const img = await fal(MODELO, {
  prompt: PROMPT,
  image_size: { width: 1024, height: 768 },
  num_images: 1,
  enable_safety_checker: true,
});
const url = img.images?.[0]?.url;
if (!url) throw new Error('sin imagen');
const sin = await fal('fal-ai/birefnet', { image_url: url, output_format: 'png' });
const png = Buffer.from(await (await fetch(sin.image.url)).arrayBuffer());
// Se recorta el borde vacío, se voltea para mirar a la derecha (como la moto de la flota) y se deja
// de su alto (120 px), en WebP.
const webp = await sharp(png)
  .trim()
  .flop()
  .resize({ height: 120, withoutEnlargement: false })
  .webp({ quality: 90 })
  .toBuffer();
writeFileSync(DESTINO, webp);
console.log(DESTINO);
