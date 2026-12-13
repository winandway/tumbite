#!/usr/bin/env node
/**
 * C-MOTOCARRO (13 dic 2026): la imagen de la tarjeta «Motocarro» de «Agrega tu vehículo» en Driver (y
 * del mosaico y la tarjeta del cliente),
 * en el estilo de la flota de marca (como `flota-moto.webp`: vehículo realista blanco con detalles
 * rojo Divoox, de lado, fondo transparente), la misma familia que la de la Motocarga. Una moto de
 * tres ruedas CERRADA, con techo y cabina para pasajeros atrás, sin conductor: el motocarro. SOLO con el modelo barato aprobado: Seedream 4 en fal.ai
 * (unos 3 centavos por imagen); nunca un modelo caro, ni como respaldo. El fondo se quita con
 * BiRefNet. Llave: ~/.config/tumbite/fal-key.
 *
 * Uso: node scripts/marca/generar-motocarro.mjs
 * Salida: flota-motocarro.webp en Driver (alto 120, como la de la moto) y en la app de clientes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const MODELO = 'fal-ai/bytedance/seedream/v4/text-to-image';
const PERMITIDOS = new Set([MODELO, 'fal-ai/birefnet']);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija de la llave en la máquina
const LLAVE = readFileSync(join(homedir(), '.config/tumbite/fal-key'), 'utf8').trim();
const DESTINOS = [
  'apps/repartidor/assets/driver/flota-motocarro.webp',
  'apps/cliente/assets/inicio-nuevo/flota-motocarro.webp',
];

const PROMPT =
  'an enclosed three-wheeled passenger motorcycle taxi (motocarro, covered auto-rickshaw style trike): one front wheel and two rear wheels, a solid roof over the whole vehicle and a rear passenger cabin with a bench seat and open side doorways, the driver seat in front under the same roof, side view facing right, single isolated vehicle, no driver, no passengers, no person, realistic product render, soft studio light, glossy white body panels and white roof with bright red (#F20D20) accents, black seats and black tires, clean modern brand illustration, centered with margin, plain pure white background, no text, no letters, no logos, no brand marks';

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
// eslint-disable-next-line security/detect-non-literal-fs-filename -- rutas fijas de este guion
for (const d of DESTINOS) writeFileSync(d, webp);
console.log(DESTINOS.join('\n'));
