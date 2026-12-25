// C-RECIBO-VIAJE (25 dic 2026): las capturas de Docs de «Tu recibo de viaje» y «Entrega el recibo a tu pasajero».
// Salen de las referencias del candado visual (la app web real de
// Divoox y Driver con un viaje de ejemplo neutro, celular de 375, tomadas en la nube): se guardan las
// originales en docs/capturas/recorrido/recibo-viaje-<nombre>-<es|en>.png y las WebP en
// docs/capturas-almacen/recorrido-recibo-viaje-<nombre>-<es|en>.webp (se suben con
// scripts/docs/subir-capturas-almacen.mjs y se miden con scripts/docs/capturas-grandes.mjs).
// Uso (desde la raíz, después de que la nube deje las referencias): node scripts/docs/capturas-recibo-viaje.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Rutas fijas de este mismo repositorio (nombres de la lista de abajo).
/* eslint-disable security/detect-non-literal-fs-filename */
const raiz = join(import.meta.dirname, '..', '..');
const referencias = join(raiz, 'e2e', 'visual', 'referencias');
const originales = join(raiz, 'docs', 'capturas', 'recorrido');
// C-PAQUETE-LIVIANO: las capturas del recorrido viven en el almacén (fuera del paquete del sitio).
const publicas = join(raiz, 'docs', 'capturas-almacen');
mkdirSync(originales, { recursive: true });
const PARES = [
  ['cliente-recibo-pregunta', 'pregunta'],
  ['cliente-recibo-acciones', 'acciones'],
  ['sitio-recibo-viaje', 'pagina'],
  ['driver-entregar-recibo', 'qr'],
];
for (const idioma of ['es', 'en'])
  for (const [referencia, nombre] of PARES) {
    const desde = join(referencias, `${referencia}-chico-${idioma}.png`);
    if (!existsSync(desde)) throw new Error(`falta la referencia ${desde}`);
    const original = join(originales, `recibo-viaje-${nombre}-${idioma}.png`);
    copyFileSync(desde, original);
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '82',
      // Las referencias ya salen al ancho del celular (escala CSS): no se agrandan.
      original,
      '-o',
      join(publicas, `recorrido-recibo-viaje-${nombre}-${idioma}.webp`),
    ]);
  }
console.log('recibo de viaje: 8 capturas listas para Docs');
