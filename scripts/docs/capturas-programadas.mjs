// C-PROGRAMADA-ANTICIPADA (17 dic 2026): las capturas de Docs de «Tu conductor de un viaje programado»
// y «Carreras programadas». Salen de las referencias del candado visual (la app web real de Divoox y
// Driver con carreras de ejemplo neutras, celular de 375, tomadas en la nube): se guardan las
// originales en docs/capturas/recorrido/programadas-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-programadas-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-programadas.mjs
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
  ['cliente-programada-conductor', 'conductor'],
  ['driver-programada-oferta', 'oferta'],
  ['driver-programadas-lista', 'lista'],
];
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `programadas-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      // Las referencias ya salen al ancho del celular (escala CSS): no se agrandan.
      original,
      '-o',
      join(publicas, `recorrido-programadas-${nombre}-${idioma}.webp`),
    ]);
  }
console.log('carreras programadas: 6 capturas listas para Docs');
