#!/usr/bin/env node
/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — todos los países. Los dibujos del inicio del cliente que
 * nacen con Camiones: el cuadro «Camiones» (y el dibujo del banner «Contrata camiones») y los cuatro
 * cuadros de «Más servicios» que solo tenían un ícono de línea (Regalos de Divoox, Viajes fijos,
 * Conductores de confianza y Paquetes para mí). El mismo estilo de los demás cuadros: objeto en 3D,
 * brillante, con rojo Divoox, sobre fondo transparente. SOLO con el modelo barato aprobado: Seedream 4
 * en fal.ai (unos 3 centavos por imagen); nunca un modelo caro, ni como respaldo. El fondo se quita
 * con BiRefNet. Llave: ~/.config/tumbite/fal-key.
 *
 * Uso: node scripts/marca/generar-inicio-camiones.mjs [camiones|regalos|viajes-fijos|confianza|paquetes ...]
 * Salida: apps/cliente/assets/inicio-nuevo/<id>.webp (lado mayor 260) y, del camión, heroe-camiones.webp.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const MODELO = 'fal-ai/bytedance/seedream/v4/text-to-image';
const PERMITIDOS = new Set([MODELO, 'fal-ai/birefnet']);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija de la llave en la máquina
const LLAVE = readFileSync(join(homedir(), '.config/tumbite/fal-key'), 'utf8').trim();
const SALIDA = 'apps/cliente/assets/inicio-nuevo';

const ESTILO =
  'single isolated object, glossy 3D product render, three-quarter view, soft frontal studio light, smooth rounded shapes, clean modern brand illustration, the object alone with nothing behind it, no backdrop plate, no frame, no tile, bright red (#F20D20) and white colors, centered with margin, plain pure white background, no text, no letters, no numbers, no logos, no brand marks, no people';
const OBJETOS = new Map([
  [
    'camiones',
    'a medium cargo box truck with a white cab and a bright red closed rectangular cargo box, six black wheels, seen from the side turned slightly to the right',
  ],
  ['regalos', 'a bright red gift box with a white satin ribbon and bow on top'],
  [
    'viajes-fijos',
    'a white desk calendar with a red top band and a small red map location pin standing in front of it',
  ],
  [
    'confianza',
    'a thick glossy white heraldic shield with a bright red border and a bright red check mark on its front, free standing',
  ],
  [
    'paquetes',
    'an open cardboard shipping box with a bright red map location pin floating above it',
  ],
]);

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

const pedidos = process.argv.slice(2).length ? process.argv.slice(2) : [...OBJETOS.keys()];
for (const id of pedidos) {
  const objeto = OBJETOS.get(id);
  if (!objeto) throw new Error(`dibujo desconocido: ${id}`);
  const img = await fal(MODELO, {
    prompt: `${objeto}. ${ESTILO}`,
    image_size: { width: 1024, height: 1024 },
    num_images: 1,
    enable_safety_checker: true,
  });
  const url = img.images?.[0]?.url;
  if (!url) throw new Error(`${id}: sin imagen`);
  const sin = await fal('fal-ai/birefnet', { image_url: url, output_format: 'png' });
  const png = Buffer.from(await (await fetch(sin.image.url)).arrayBuffer());
  const recortado = await sharp(png).trim().png().toBuffer();
  const cuadro = await sharp(recortado)
    .resize({ width: 260, height: 260, fit: 'inside' })
    .webp({ quality: 86, alphaQuality: 90 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- destino armado con un id de la lista cerrada
  writeFileSync(join(SALIDA, `${id}.webp`), cuadro);
  console.log(`${id}: ${join(SALIDA, `${id}.webp`)}`);
  if (id === 'camiones') {
    // El mismo camión, más grande, para el banner «Contrata camiones» del carrusel.
    const heroe = await sharp(recortado)
      .resize({ width: 640, height: 480, fit: 'inside' })
      .webp({ quality: 86, alphaQuality: 90 })
      .toBuffer();
    writeFileSync(join(SALIDA, 'heroe-camiones.webp'), heroe);
    console.log(`camiones: ${join(SALIDA, 'heroe-camiones.webp')}`);
  }
}
