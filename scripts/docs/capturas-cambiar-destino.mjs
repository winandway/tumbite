// C-CAMBIAR-DESTINO (2 dic 2026): las capturas de Docs de «Cambia el destino de tu viaje» y «Cuando
// el pasajero cambia el destino». Salen de las referencias del candado visual (la app web real de
// Divoox y Driver con un viaje de ejemplo neutro, celular de 375, tomadas en la nube): se guardan las
// originales en docs/capturas/recorrido/cambiar-destino-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-cambiar-destino-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-cambiar-destino.mjs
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
  ['cliente-destino-boton', 'boton'],
  ['cliente-cambiar-destino', 'precio'],
  ['driver-destino-cambiado', 'aviso'],
];
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `cambiar-destino-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      // Las referencias ya salen al ancho del celular (escala CSS): no se agrandan.
      original,
      '-o',
      join(publicas, `recorrido-cambiar-destino-${nombre}-${idioma}.webp`),
    ]);
  }
console.log('cambiar destino: 6 capturas listas para Docs');
