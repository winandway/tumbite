// C-PIN-MATA-MAPA (8 dic 2026): las capturas de Docs de «Si no dejan entrar a tu conductor» (pasajero)
// y «Empieza con el PIN del pasajero» (conductor). Salen de las referencias del candado visual (la app
// web real de Divoox y Driver con un viaje de ejemplo neutro, celular de 375, tomadas en la nube): se
// guardan las originales en docs/capturas/recorrido/pin-mata-mapa-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-pin-mata-mapa-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-pin-mata-mapa.mjs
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
// La de Driver se corta por encima de lo que la nube tapa (el mapa y el deslizador animados salen como
// un bloque de color en la referencia): en Docs se ve la tarjeta del PIN, el chat y el cobro.
const PARES = [
  ['cliente-pin-entrada', 'pin', null],
  ['cliente-recogida-real', 'precio', null],
  ['driver-pin-lejos', 'conductor', [0, 0, 375, 540]],
];
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre, recorte] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `pin-mata-mapa-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      ...(recorte ? ['-crop', ...recorte.map(String)] : []),
      original,
      '-o',
      join(publicas, `recorrido-pin-mata-mapa-${nombre}-${idioma}.webp`),
    ]);
  }
console.log('PIN mata mapa: 6 capturas listas para Docs');
