// C-VIAJE-TERCERO (6 dic 2026): las capturas de Docs de «Pide un viaje para otra persona». Salen de
// las referencias del candado visual (la app web real de Divoox, el enlace de la persona y Driver con
// un viaje de ejemplo neutro, celular de 375, tomadas en la nube): se guardan las originales en
// docs/capturas/recorrido/viaje-tercero-<nombre>-<es|en>.png y las WebP en
// apps/panel/public/docs/recorrido-viaje-tercero-<nombre>-<es|en>.webp.
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-viaje-tercero.mjs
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
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `viaje-tercero-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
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
