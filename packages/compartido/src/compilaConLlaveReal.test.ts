// C-COMPILA-CON-LLAVE-REAL (6 dic 2026): Driver 0.1.90 salió a la tienda con el relleno de la llave
// del mapa. Ninguna compilación de Android de las tres apps arranca si la llave falta o es el relleno.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const RAIZ = join(__dirname, '../../..');
const requerir = createRequire(join(RAIZ, 'package.json'));
const LLAVE_FALSA = 'AIzaSyEJEMPLO_SOLO_PARA_PRUEBAS_0000';
const VARIABLES = [
  'EAS_BUILD',
  'EAS_BUILD_PLATFORM',
  'GOOGLE_MAPS_ANDROID_KEY',
  'EXPO_PUBLIC_DIVOOX_VARIANTE',
] as const;
const antes = Object.fromEntries(VARIABLES.map((v) => [v, process.env[v]]));

type Config = { name?: string; android?: { config?: { googleMaps?: { apiKey?: string } } } };
function configFinal(app: string): Config {
  const base = JSON.parse(readFileSync(join(RAIZ, 'apps', app, 'app.json'), 'utf8')).expo;
  const archivo = join(RAIZ, 'apps', app, 'app.config.js');
  const fabrica = requerir(archivo) as (a: { config: unknown }) => Config;
  return fabrica({ config: base });
}
function poner(valores: Partial<Record<(typeof VARIABLES)[number], string>>) {
  for (const v of VARIABLES) delete process.env[v];
  Object.assign(process.env, valores);
}

afterEach(() => {
  for (const v of VARIABLES)
    if (antes[v] === undefined) delete process.env[v];
    else process.env[v] = antes[v];
});

describe('C-COMPILA-CON-LLAVE-REAL', () => {
  for (const app of ['cliente', 'repartidor']) {
    it(`${app}: compilación de Android sin llave → se para con un error claro`, () => {
      poner({ EAS_BUILD: 'true' });
      expect(() => configFinal(app)).toThrow(/NO SE COMPILA.*llave del mapa/);
    });
    it(`${app}: con el relleno de app.json → se para`, () => {
      poner({ EAS_BUILD: 'true', GOOGLE_MAPS_ANDROID_KEY: 'PON_AQUI_LA_LLAVE_DE_GOOGLE_MAPS' });
      expect(() => configFinal(app)).toThrow(/NO SE COMPILA/);
    });
    it(`${app}: con una llave de Google → compila y la lleva`, () => {
      poner({ EAS_BUILD: 'true', GOOGLE_MAPS_ANDROID_KEY: LLAVE_FALSA });
      expect(configFinal(app).android?.config?.googleMaps?.apiKey).toBe(LLAVE_FALSA);
    });
    it(`${app}: fuera de una compilación (desarrollo) o en iPhone no estorba`, () => {
      poner({});
      expect(() => configFinal(app)).not.toThrow();
      // C-IPHONE-SOLO-VIAJES: el iPhone de la app de clientes se compila siempre en la variante «viajes».
      poner({
        EAS_BUILD: 'true',
        EAS_BUILD_PLATFORM: 'ios',
        ...(app === 'cliente' ? { EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes' } : {}),
      });
      expect(() => configFinal(app)).not.toThrow();
    });
  }
  it('restaurante (sin mapa nativo) compila sin llave', () => {
    poner({ EAS_BUILD: 'true' });
    expect(() => configFinal('restaurante')).not.toThrow();
  });
  it('las tres apps pasan su configuración por la guardia', () => {
    for (const app of ['cliente', 'repartidor', 'restaurante'])
      expect(readFileSync(join(RAIZ, 'apps', app, 'app.config.js'), 'utf8')).toMatch(
        /exigirLlaveMapaReal\(/,
      );
  });
});
