// C-MAPA-SIN-SENAL (6 dic 2026): las capturas de Docs de «Descarga el mapa de tu zona para no
// perderte sin señal». Salen de las referencias del candado visual (la app web real de Driver, celular
// de 375, tomadas en la nube): la tarjeta del inicio al conectarse y «Mapa sin señal» en Ayuda. Se
// guardan las originales en docs/capturas/recorrido/mapa-sin-senal-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-mapa-sin-senal-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-mapa-sin-senal.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Rutas fijas de este mismo repositorio (nombres de la lista de abajo).
/* eslint-disable security/detect-non-literal-fs-filename */
const raiz = join(import.meta.dirname, '..', '..');
const referencias = join(raiz, 'e2e', 'visual', 'referencias');
const originales = join(raiz, 'docs', 'capturas', 'recorrido');
const publicas = join(raiz, 'apps', 'panel', 'public', 'docs');
mkdirSync(originales, { recursive: true });
const PARES = [
  ['driver-mapa-sin-senal', 'tarjeta'],
  ['driver-ayuda-mapa-sin-senal', 'ayuda'],
];
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `mapa-sin-senal-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      // Las referencias ya salen al ancho del celular (escala CSS): no se agrandan.
      original,
      '-o',
      join(publicas, `recorrido-mapa-sin-senal-${nombre}-${idioma}.webp`),
    ]);
  }
console.log('mapa sin señal: 4 capturas listas para Docs');
