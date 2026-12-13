import { describe, expect, it } from 'vitest';
import { RUTAS_CORTAS_ADMIN, llevaABaseAdmin } from '@tumbite/compartido';
import { sinIdioma } from './rutaIdioma';

/**
 * C-CAMILA-ENLACES-RICHARD (30 nov 2026, Gerencia: Richard, con su sesión, abrió /es/panel/agents y le
 * salió «Esta página no existe») — todos los países. Cada enlace corto que Camila le pasa a Richard, en
 * inglés (/panel/…) y en español (/es/panel/…), es una dirección que el panel lleva a su pantalla bajo la
 * dirección privada (App quita el «/es» y PanelApp salta con llevaABaseAdmin). Comprobado en ROJO: con
 * la lista vieja (sin agents, zones, moto, cities ni zone-managers) estas direcciones no saltaban.
 */
const ENLACES = [
  'zones',
  'moto',
  'cities',
  'verifications',
  'agents',
  'zone-managers',
  'contracts',
  'manager-permissions',
];

describe('C-CAMILA-ENLACES-RICHARD · los enlaces cortos en los dos idiomas', () => {
  it('todos los enlaces de Camila están en la lista de direcciones cortas', () => {
    for (const e of ENLACES) expect(RUTAS_CORTAS_ADMIN).toContain(e);
  });

  for (const prefijo of ['', '/es'])
    for (const e of ENLACES)
      it(`${prefijo}/panel/${e} salta a la dirección privada`, () => {
        expect(llevaABaseAdmin(sinIdioma(`${prefijo}/panel/${e}`))).toBe(true);
      });
});
