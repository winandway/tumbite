// C-VIAJE-TERCERO (6 dic 2026): las capturas de Docs de «Pide un viaje para otra persona». Salen de
// las referencias del candado visual (la app web real de Divoox, el enlace de la persona y Driver con
// un viaje de ejemplo neutro, celular de 375, tomadas en la nube): se guardan las originales en
// docs/capturas/recorrido/viaje-tercero-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-viaje-tercero-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-viaje-tercero.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

// Rutas fijas de este mismo repositorio (nombres de la lista de abajo).
/* eslint-disable security/detect-non-literal-fs-filename */
const raiz = join(import.meta.dirname, '..', '..');
const referencias = join(raiz, 'e2e', 'visual', 'referencias');
const originales = join(raiz, 'docs', 'capturas', 'recorrido');
const publicas = join(raiz, 'apps', 'panel', 'public', 'docs');
mkdirSync(originales, { recursive: true });
const PARES = [
  ['cliente-tercero-chip', 'chip'],
  ['cliente-tercero-hoja', 'hoja'],
  ['cliente-tercero-formulario', 'formulario'],
  ['cliente-tercero-pedir', 'pedir'],
  ['cliente-tercero-pago', 'pago'],
  ['cliente-tercero-en-curso', 'en-curso'],
  ['persona-tercero-enlace', 'enlace'],
  ['driver-tercero-oferta', 'oferta'],
  ['driver-tercero-recogida', 'recogida'],
];

/**
 * El candado visual tapa en magenta lo que cambia solo (el mapa y su barra). En una guía eso se ve
 * roto: el mapa queda como un cuadro gris claro, y en «recogida» se recorta la barra de abajo.
 */
async function limpiar(desde, hacia, nombre) {
  const { data, info } = await sharp(desde)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let primera = info.height;
  for (let i = 0; i < data.length; i += 3) {
    if (data.readUInt8(i) > 240 && data.readUInt8(i + 1) < 15 && data.readUInt8(i + 2) > 240) {
      primera = Math.min(primera, Math.floor(i / 3 / info.width));
      data.set([232, 234, 237], i);
    }
  }
  let imagen = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
  if (nombre === 'recogida' && primera < info.height) {
    // Hasta el borde de arriba de la barra del botón (queda a unos 40 px sobre lo tapado).
    const alto = primera - Math.round(info.width * 0.11);
    imagen = imagen.extract({ left: 0, top: 0, width: info.width, height: alto });
  }
  await imagen.png().toFile(hacia);
}

for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `viaje-tercero-${nombre}-${idioma}.png`);
    await limpiar(desde, original, nombre);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      original,
      '-o',
      join(publicas, `recorrido-viaje-tercero-${nombre}-${idioma}.webp`),
    ]);
  }
console.log(`viaje para otra persona: ${PARES.length * 2} capturas listas para Docs`);
