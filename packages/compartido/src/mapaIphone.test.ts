import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-MAPA-GOOGLE-EN-IPHONE (26 dic 2026) — todos los países. El mapa de Google en iPhone queda listo
 * detrás de una variable de la compilación. Sin la variable no cambia nada.
 */
const requerir = createRequire(import.meta.url);
const { conMapaGoogleEnIphone } = requerir('../mapaIphone.cjs') as {
  conMapaGoogleEnIphone: (
    c: Record<string, unknown>,
    env: Record<string, string | undefined>,
  ) => Record<string, unknown>;
};
const BASE = { name: 'Divoox', ios: { bundleIdentifier: 'x' }, plugins: ['uno'], extra: { a: 1 } };
const LLAVE = `AIza${'k'.repeat(30)}`;
const raiz = join(__dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-MAPA-GOOGLE-EN-IPHONE', () => {
  it('sin la variable, la configuración sale idéntica (hoy no cambia nada)', () => {
    expect(conMapaGoogleEnIphone(BASE, {})).toBe(BASE);
    expect(conMapaGoogleEnIphone(BASE, { GOOGLE_MAPS_IOS_KEY: '  ' })).toBe(BASE);
  });

  it('con la llave: mapa de Google en iPhone, su complemento y la marca que leen las pantallas', () => {
    const c = conMapaGoogleEnIphone(BASE, { GOOGLE_MAPS_IOS_KEY: LLAVE });
    expect(c.ios).toEqual({ bundleIdentifier: 'x', config: { googleMapsApiKey: LLAVE } });
    expect(c.plugins).toEqual(['uno', ['react-native-maps', { iosGoogleMapsApiKey: LLAVE }]]);
    // Con la llave de Android (por variable o ya en la configuración), el complemento la recibe:
    // si no, la borra del manifiesto y Android sale sin mapa.
    const ANDROID = `AIza${'a'.repeat(30)}`;
    const esperado = { iosGoogleMapsApiKey: LLAVE, androidGoogleMapsApiKey: ANDROID };
    expect(
      conMapaGoogleEnIphone(BASE, { GOOGLE_MAPS_IOS_KEY: LLAVE, GOOGLE_MAPS_ANDROID_KEY: ANDROID })
        .plugins,
    ).toEqual(['uno', ['react-native-maps', esperado]]);
    const conLlaveEnConfig = { ...BASE, android: { config: { googleMaps: { apiKey: ANDROID } } } };
    expect(conMapaGoogleEnIphone(conLlaveEnConfig, { GOOGLE_MAPS_IOS_KEY: LLAVE }).plugins).toEqual(
      ['uno', ['react-native-maps', esperado]],
    );
    expect(c.extra).toEqual({ a: 1, mapaGoogleIphone: true });
  });

  it('con un relleno en vez de la llave, la compilación se para', () => {
    expect(() => conMapaGoogleEnIphone(BASE, { GOOGLE_MAPS_IOS_KEY: 'PON_AQUI' })).toThrow(
      /GOOGLE_MAPS_IOS_KEY/,
    );
  });

  it('Divoox y Driver pasan su configuración por la pieza, y sus mapas de viaje leen la marca', () => {
    for (const app of ['cliente', 'repartidor'])
      expect(leer(`apps/${app}/app.config.js`)).toMatch(
        /conMapaGoogleEnIphone\(\s*exigirLlaveMapaReal\(/,
      );
    for (const mapa of [
      'apps/cliente/src/MapaEntrega.tsx',
      'apps/repartidor/src/piezas/MapaViaje.tsx',
      'apps/repartidor/src/piezas/Mapa.tsx',
    ])
      expect(leer(mapa)).toContain('provider={proveedorDelMapa()}');
    // La ruta de Google solo se pide y se pinta si el mapa es de Google (regla en una sola pieza).
    expect(leer('apps/cliente/src/MapaEntrega.tsx')).toContain('mapaDeGoogle: esMapaDeGoogle(),');
    expect(leer('apps/repartidor/src/viajes/useRutaMapa.ts')).toContain(
      'mapaDeGoogle: esMapaDeGoogle(),',
    );
  });
});
