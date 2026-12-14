// C-CAPTURAS-ALMACEN (14 dic 2026): las capturas de Docs viven en el almacén del sitio
// (docs/capturas-almacen → `docs-captura/<nombre>`, servidas en /docs/<nombre>.webp por el servidor) y
// no engordan el paquete. Solo se quedan en apps/panel/public/docs las que muestran las páginas
// públicas: la web de Divoox Flex (flex-*), «Cómo funciona» (tres recorridos, es y en) y la página de
// descargas (iphone-web-*). Esas se
// cargan sin el almacén, también en la verificación de la nube y en el candado visual.
import { existsSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
export const CARPETA_SITIO = join(RAIZ, 'apps', 'panel', 'public', 'docs');
export const CARPETA_ALMACEN = join(RAIZ, 'docs', 'capturas-almacen');
export const EN_EL_SITIO =
  /^(flex-[a-z0-9-]+|iphone-web-[a-z0-9-]+|recorrido-(cliente-inicio|restapp-nuevo|repartidor-oferta)-(es|en))\.webp$/;

/** Pasa a la carpeta del sitio las capturas de las páginas públicas que quedaron en el almacén. */
export function ordenarCapturas() {
  if (!existsSync(CARPETA_ALMACEN)) return 0;
  let n = 0;
  for (const f of readdirSync(CARPETA_ALMACEN).filter((x) => EN_EL_SITIO.test(x))) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas del repo
    renameSync(join(CARPETA_ALMACEN, f), join(CARPETA_SITIO, f));
    n++;
  }
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`)
  console.log(`capturas: ${ordenarCapturas()} pasaron a la carpeta del sitio`);
