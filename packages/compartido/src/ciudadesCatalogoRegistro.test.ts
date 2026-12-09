import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leerArchivoCatalogo } from './catalogoLugares';
import { ciudadDeLugar, leerImportacionCiudades } from './ciudadesCatalogo';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard antes de las campañas) — Venezuela. Cada uno de
 * los 18 municipios de Aragua y los 14 de Carabobo tiene que poder ELEGIRSE en el registro (el mismo
 * catálogo de lugares sirve a la app de clientes, a Driver y a la web) y lo elegido tiene que caer en
 * su ciudad del catálogo: si no, esa ciudad saldría siempre en cero en la tabla de penetración.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (ruta: string) => JSON.parse(readFileSync(join(raiz, ruta), 'utf8')) as unknown;

describe('C-CIUDADES-MUNICIPIOS: el registro ofrece los 32 municipios de Aragua y Carabobo', () => {
  for (const [archivo, estado] of [
    ['aragua', 'D'],
    ['carabobo', 'G'],
  ] as const) {
    it(`${archivo}: cada ciudad de la lista tiene en el registro un lugar elegible que cae en ella`, () => {
      const lugares = leerArchivoCatalogo(
        leer(`apps/panel/public/lugares/VE/${estado}.json`),
        'VE',
        estado,
      );
      const { ciudades, errores } = leerImportacionCiudades(
        leer(`packages/compartido/src/ciudadesCatalogo.${archivo}.json`),
      );
      expect(errores).toEqual([]);
      const sinLugar = ciudades
        .filter(
          (c) =>
            !lugares.some(
              (l) => ciudadDeLugar(ciudades, estado, l.municipio, l.ciudad)?.id === c.id,
            ),
        )
        .map((c) => `${c.ciudad} (${c.municipio})`);
      expect(sinLugar).toEqual([]);
    });
  }
});
