import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIAS_SOCIO_FLOTA } from '../sitio/docs/socioFlota';
import { TEXTOS_PANEL } from './textos';

/**
 * C-FLEET-PARTNER-NOMBRE (16 dic 2026, Richard por Gerencia: «me gusta más en inglés. Fleet Partner…
 * Vamos a llamarlo así») — todos los países. El programa se llama «Fleet Partner» en TODOS los
 * idiomas, también en español, como nombre propio que no se traduce: el menú y el título del panel del
 * socio, la sección del superadmin («Fleet Partners»), los avisos de Driver, la novedad, Docs y los
 * correos. Dentro de una pantalla se puede decir «tus conductores» o «tu flota». La ruta /panel/fleet y
 * los nombres internos (tablas, código) no cambian.
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');

/** Los archivos con texto visible del programa (panel, web, Docs, servidor y textos compartidos). */
const ARCHIVOS = [
  'apps/panel/src/panel/MiFlotaSocio.tsx',
  'apps/panel/src/panel/SuperSociosFlota.tsx',
  'apps/panel/src/panel/FlotaAgregar.tsx',
  'apps/panel/src/panel/FlotaCobroSemanal.tsx',
  'apps/panel/src/panel/textos.ts',
  'apps/panel/src/sitio/Invitacion.tsx',
  'apps/panel/src/sitio/docs/socioFlota.ts',
  'apps/servidor/src/flotaRegimen.ts',
  'apps/servidor/src/socioFlota.ts',
  'apps/servidor/src/rutas/socioFlota.ts',
  'apps/servidor/src/mensajesEnLineas.ts',
  'apps/servidor/src/novedades/novedad-2026-12-16-flota-regimen.ts',
  'apps/servidor/src/ayudaInterna/guias.ts',
  'packages/compartido/src/bonoBienvenida.ts',
];

/** Lo que el público lee, sin los comentarios del código. */
const visible = (ruta: string) =>
  readFileSync(join(RAIZ, ruta), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');

describe('C-FLEET-PARTNER-NOMBRE · el programa se llama «Fleet Partner» en los dos idiomas', () => {
  it('ningún texto visible dice «Socio de Flota», «Mi flota» ni «My fleet»', () => {
    for (const ruta of ARCHIVOS) {
      const texto = visible(ruta);
      expect(texto, ruta).not.toMatch(/Socios? de Flota/);
      expect(texto, ruta).not.toMatch(/[«'"`]Mi flota[»'"`]/);
      expect(texto, ruta).not.toMatch(/My fleet/);
    }
  });

  it('el menú del panel del socio dice «Fleet Partner» en español y en inglés', () => {
    expect(TEXTOS_PANEL.es.miFlota).toBe('Fleet Partner');
    expect(TEXTOS_PANEL.en.miFlota).toBe('Fleet Partner');
  });

  it('la guía de Docs se llama «Fleet Partner» en español y en inglés', () => {
    expect(GUIAS_SOCIO_FLOTA.es.titulo).toMatch(/^Fleet Partner/);
    expect(GUIAS_SOCIO_FLOTA.en.titulo).toMatch(/^Fleet Partner/);
    expect(JSON.stringify(GUIAS_SOCIO_FLOTA.es)).not.toMatch(/Socios? de Flota|«Mi flota»/);
  });

  it('el superadmin, el panel del socio, la web y los avisos de Driver usan el nombre', () => {
    for (const [ruta, debe] of [
      ['apps/panel/src/panel/SuperSociosFlota.tsx', /titulo: 'Fleet Partners'/g],
      ['apps/panel/src/panel/MiFlotaSocio.tsx', /titulo: 'Fleet Partner'/g],
      ['apps/panel/src/sitio/Invitacion.tsx', /Fleet Partner de Divoox/],
      ['apps/servidor/src/flotaRegimen.ts', /Fleet Partner/],
      ['apps/servidor/src/novedades/novedad-2026-12-16-flota-regimen.ts', /de un Fleet Partner/],
    ] as const) {
      const texto = visible(ruta);
      expect(texto, ruta).toMatch(debe);
      // El título va igual en los dos idiomas (es y en): dos veces en la tabla de textos.
      if (debe.global) expect(texto.match(debe)?.length, ruta).toBe(2);
    }
  });
});
