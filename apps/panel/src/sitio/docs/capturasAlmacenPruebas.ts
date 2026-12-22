import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * C-CAPTURAS-ALMACEN (14 dic 2026, autorizado por Gerencia) — todos los países. Las capturas de Docs
 * que no caben en el paquete del sitio (C-PAQUETE-DIETA) viven en docs/capturas-almacen/ (fuera del
 * paquete), se suben al almacén con scripts/docs/subir-capturas-almacen.mjs y el servidor las sirve
 * en su dirección de siempre, /docs/<nombre>.webp. Para las pruebas cuentan como capturas que existen.
 */
export const CARPETA_CAPTURAS_ALMACEN = join(process.cwd(), 'docs', 'capturas-almacen');

export const CAPTURAS_EN_ALMACEN: ReadonlySet<string> = new Set(
  existsSync(CARPETA_CAPTURAS_ALMACEN)
    ? readdirSync(CARPETA_CAPTURAS_ALMACEN)
        .filter((f) => /^[a-z0-9-]+\.webp$/.test(f))
        .map((f) => `/docs/${f}`)
    : [],
);

const PUBLICO = join(process.cwd(), 'apps', 'panel', 'public');

/**
 * C-PAQUETE-LIVIANO (22 dic 2026): ¿existe la captura `/docs/<nombre>.webp`, en el paquete o en el
 * almacén? Las pruebas de Docs la usan en vez de mirar solo apps/panel/public: las del recorrido
 * viven en docs/capturas-almacen/ y el servidor las sirve en la misma dirección.
 */
export function capturaExiste(src: string): boolean {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta de una captura de Docs del repo
  return existsSync(join(PUBLICO, src)) || CAPTURAS_EN_ALMACEN.has(src);
}
