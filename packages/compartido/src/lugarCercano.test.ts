import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { crearCatalogoLugares } from './catalogoLugares';
import { ciudadEscritaValida, estadosConPunto, lugarDeCoordenadas } from './lugarCercano';

/** C-ESPERA-LUGAR-REAL: el catálogo de verdad, leído del disco (el mismo que sirve el sitio). */
const catalogo = crearCatalogoLugares({
  base: '',
  fetch: async (ruta) => {
    try {
      const datos = JSON.parse(
        readFileSync(join(__dirname, '../../../apps/panel/public', ruta), 'utf8'),
      ) as unknown;
      return { ok: true, json: async () => datos };
    } catch {
      return { ok: false, json: async () => null };
    }
  },
});

describe('la ciudad real de unas coordenadas (C-ESPERA-LUGAR-REAL)', () => {
  it('las coordenadas de quien escribió «Zulia Venezuela» dan su pueblo, su municipio y su estado', async () => {
    const l = await lugarDeCoordenadas(catalogo, 8.8472957, -71.6518713);
    expect(l).toMatchObject({ pais: 'VE', estado: 'V' });
    expect(l?.ciudad).toBeTruthy();
    expect(l?.municipio).toBeTruthy();
    expect(l?.lugarId).toMatch(/^gn:\d+$/);
    expect(l?.km).toBeLessThan(30);
  });

  it('Caja Seca sale como Caja Seca, en el Zulia', async () => {
    const l = await lugarDeCoordenadas(catalogo, 9.149896953730629, -71.0800695978105);
    expect(l).toMatchObject({ pais: 'VE', estado: 'V', ciudad: 'Caja Seca' });
  });

  it('al lado, Nueva Bolivia sale como Nueva Bolivia, en Mérida (el caserío más cercano no gana)', async () => {
    const l = await lugarDeCoordenadas(catalogo, 9.1377703, -71.09447);
    expect(l).toMatchObject({ pais: 'VE', estado: 'L', ciudad: 'Nueva Bolivia' });
  });

  it('en el mar o en un país sin catálogo no inventa una ciudad', async () => {
    expect(await lugarDeCoordenadas(catalogo, 14.5, -64.0)).toBeNull();
    expect(estadosConPunto(48.85, 2.35)).toEqual([]);
  });
});

describe('la ciudad escrita a mano (C-ESPERA-LUGAR-REAL)', () => {
  it('un estado o un país solos no son una ciudad; un correo o solo números tampoco', () => {
    for (const x of [
      'Zulia Venezuela',
      'Zulia',
      'Estado Zulia',
      'Venezuela',
      'MI',
      'Michigan',
      'Florida USA',
      'ana@correo.com',
      '12345',
      '',
    ])
      expect(ciudadEscritaValida(x), x).toBe(false);
  });

  it('una ciudad de verdad vale, aunque traiga su estado y su país', () => {
    for (const x of [
      'Caja Seca',
      'Venezuela caja seca estado Zulia',
      'Nueva Bolivia',
      'El Vigía',
      'Mérida',
      'Barinas',
      'Novi',
      'Miami, Florida',
    ])
      expect(ciudadEscritaValida(x), x).toBe(true);
  });
});
