// Pasa las capturas del recorrido (docs/capturas/recorrido/*.png, las originales) a las versiones
// livianas de Docs (apps/panel/public/docs/recorrido-<nombre>-<idioma>.webp). Las del celular se
// achican a la mitad; las del panel quedan a su ancho. Uso: npm run recorrido:docs
// C-PAQUETE-LIVIANO (22 dic 2026): van a docs/capturas-almacen/ (fuera del paquete del sitio); solo
// las que usa una página de la web fuera de Docs se quedan en apps/panel/public/docs/. Después de
// rehacerlas: node scripts/docs/subir-capturas-almacen.mjs (las sube antes de publicar).
/* eslint-disable security/detect-non-literal-fs-filename -- rutas de carpetas fijas del repositorio y nombres de sus propias capturas */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { CARPETA_ALMACEN, capturasDeLaWeb, vaAlAlmacen } from '../docs/capturasPaquete.mjs';

const raiz = join(import.meta.dirname, '..', '..');
const origen = join(raiz, 'docs', 'capturas', 'recorrido');
const publica = join(raiz, 'apps', 'panel', 'public', 'docs');
const deLaWeb = capturasDeLaWeb();
let n = 0;
let alAlmacen = 0;
// C-AYUDA-INTERNA: lo del superadmin nunca pasa a Docs públicos, aunque quede una original aquí.
const INTERNA = /^(moderacion-computadora-bandeja-|super-)/;
for (const archivo of readdirSync(origen).filter((f) => f.endsWith('.png') && !INTERNA.test(f))) {
  // Las del panel del restaurante y las páginas web (web-…) quedan a su ancho.
  // Y las tomadas en una computadora (`-computadora-`), como la cámara web de la foto de la puerta.
  const celular =
    !archivo.startsWith('restaurante-') &&
    !archivo.startsWith('web-') &&
    !archivo.includes('-computadora-');
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    ...(celular ? ['-resize', '540', '0'] : []),
    join(origen, archivo),
    '-o',
    join(destinoDe(nombreDe(archivo)), nombreDe(archivo)),
  ]);
  // Nunca dos copias: si va al almacén, la vieja del paquete se quita (y al revés).
  const otra = join(
    destinoDe(nombreDe(archivo)) === publica ? CARPETA_ALMACEN : publica,
    nombreDe(archivo),
  );
  if (existsSync(otra)) rmSync(otra);
  if (destinoDe(nombreDe(archivo)) === CARPETA_ALMACEN) alAlmacen++;
  n++;
}
console.log(
  `recorrido: ${n} capturas listas para Docs (${alAlmacen} en el almacén: súbelas con node scripts/docs/subir-capturas-almacen.mjs)`,
);

function nombreDe(png) {
  return `recorrido-${png.replace(/\.png$/, '.webp')}`;
}
function destinoDe(nombre) {
  return vaAlAlmacen(nombre, deLaWeb) ? CARPETA_ALMACEN : publica;
}
