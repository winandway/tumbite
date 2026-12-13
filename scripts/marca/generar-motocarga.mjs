#!/usr/bin/env node
/**
 * C-MOTOCARGA (13 dic 2026): la imagen de la tarjeta «Motocarga» de «Agrega tu vehículo» en Driver,
 * en el estilo de la flota de marca (como `flota-moto.webp`: vehículo realista blanco con detalles
 * rojo Divoox, de lado, fondo transparente). Una moto de tres ruedas con cajón de carga atrás, sin
 * conductor: la motocarga venezolana. SOLO con el modelo barato aprobado: Seedream 4 en fal.ai
 * (unos 3 centavos por imagen); nunca un modelo caro, ni como respaldo. El fondo se quita con
 * BiRefNet. Llave: ~/.config/tumbite/fal-key.
 *
 * Uso: node scripts/marca/generar-motocarga.mjs
 * Salida: apps/repartidor/assets/driver/flota-motocarga.webp (alto 120, como la de la moto).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const MODELO = 'fal-ai/bytedance/seedream/v4/text-to-image';
const PERMITIDOS = new Set([MODELO, 'fal-ai/birefnet']);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija de la llave en la máquina
const LLAVE = readFileSync(join(homedir(), '.config/tumbite/fal-key'), 'utf8').trim();
const DESTINO = 'apps/repartidor/assets/driver/flota-motocarga.webp';

const PROMPT =
  'a three-wheeled cargo motorcycle (motocarro, cargo trike): the front half of a 150cc motorcycle with one front wheel, handlebar and seat, and at the back a rectangular open cargo box mounted over two rear wheels on an axle, side view facing right, single isolated vehicle, no rider, no person, no cargo inside the box, realistic product render, soft studio light, glossy white body panels and white cargo box with bright red (#F20D20) accents, black seat and black tires, clean modern brand illustration, centered with margin, plain pure white background, no text, no letters, no logos, no brand marks';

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
// Se recorta el borde vacío (el modelo ya la entrega mirando a la derecha, como la moto de la flota) y
// se deja de su alto (120 px), en WebP.
const webp = await sharp(png)
  .trim()
  .resize({ height: 120, withoutEnlargement: false })
  .webp({ quality: 90 })
  .toBuffer();
writeFileSync(DESTINO, webp);
console.log(DESTINO);
