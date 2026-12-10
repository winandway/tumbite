// C-VERIFICADOR-SERVICIOS (10 dic 2026): los servicios que el verificador de publicación acepta en
// producción salen del MISMO código que los declara (SERVICIOS_IMPLEMENTADOS y SERVICIOS_EN_PRUEBA de
// apps/servidor/src/esquema.ts), no de una lista copiada a mano. La lista a mano no conocía «carga»
// y dejó el «despues» en rojo el día que Carga abrió en un país.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ESQUEMA = fileURLToPath(new URL('../../apps/servidor/src/esquema.ts', import.meta.url));

/** Las claves de un `new Map<string, number>([...])` exportado con ese nombre en la fuente. */
function clavesDe(fuente, nombre) {
  const inicio = fuente.indexOf(`export const ${nombre} = new Map`);
  if (inicio < 0) throw new Error(`esquema.ts ya no declara ${nombre}`);
  const fin = fuente.indexOf(']);', inicio);
  const cuerpo = fuente.slice(inicio, fin).replace(/\/\/[^\n]*/g, '');
  return [...cuerpo.matchAll(/\['([a-z_]+)',\s*\d+\]/g)].map((m) => m[1]);
}

/** Todo servicio que este código sabe atender, en producción o abierto por país. */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- ruta fija del esquema, junto a este guion
export function serviciosConocidos(fuente = readFileSync(ESQUEMA, 'utf8')) {
  return [
    ...new Set([
      ...clavesDe(fuente, 'SERVICIOS_IMPLEMENTADOS'),
      ...clavesDe(fuente, 'SERVICIOS_EN_PRUEBA'),
    ]),
  ].sort();
}
