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
 * ¿Existe esta captura de Docs? Cuenta igual si está en la carpeta del sitio (las de las páginas
 * públicas: Divoox Flex y «Cómo funciona») o en el almacén (todas las demás). Recibe la dirección
 * pública, /docs/<nombre>.webp, como la usan las guías.
 */
export const capturaExiste = (src: string): boolean =>
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- dirección de una guía, dentro de public
  CAPTURAS_EN_ALMACEN.has(src) || existsSync(join(PUBLICO, src));
