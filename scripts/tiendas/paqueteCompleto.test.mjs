import { describe, expect, it } from 'vitest';
import {
  RELLENO_MAPA,
  faltaVersionVisible,
  faltasDelPaquete,
  versionVisibleDelManifiesto,
} from './guardia-nube.mjs';

/**
 * C-MAPA-EN-LA-SUBIDA (6 dic 2026, auditor de tiendas): Driver 0.1.90 llegó a la tienda con el relleno
 * en vez de la llave del mapa porque se compiló por un camino que no lo comprobaba. Ahora lo frena la
 * SUBIDA (publicar-google-play.mjs y subir-google-play.mjs), que es por donde pasa todo camino.
 */
describe('C-MAPA-EN-LA-SUBIDA: ningún paquete con mapa sube sin su llave', () => {
  const conLlave = (texto) => Buffer.from(`<manifest>${texto}</manifest>`, 'utf16le');
  it('Driver o Divoox con el relleno no suben', () => {
    for (const app of ['repartidor', 'cliente'])
      expect(faltasDelPaquete(app, conLlave(RELLENO_MAPA))).toContain('relleno');
  });
  it('Driver o Divoox sin ninguna llave del mapa no suben', () => {
    for (const app of ['repartidor', 'cliente'])
      expect(faltasDelPaquete(app, conLlave('sin nada'))).toContain('sin-llave');
  });
  it('con la llave real suben', () => {
    expect(faltasDelPaquete('repartidor', conLlave('AIzaSyEJEMPLO0000'))).toEqual([]);
    expect(faltasDelPaquete('cliente', Buffer.from('AIzaSyEJEMPLO0000', 'utf8'))).toEqual([]);
  });
  it('Merchant no usa el mapa nativo: no se le exige llave, pero nunca el relleno', () => {
    expect(faltasDelPaquete('restaurante', conLlave('sin nada'))).toEqual([]);
    expect(faltasDelPaquete('restaurante', conLlave(RELLENO_MAPA))).toContain('relleno');
  });
});

/**
 * C-VERSION-VISIBLE-EN-LA-SUBIDA (14 dic 2026, Gerencia): la ficha de Merchant decía 0.1.0 y el aviso
 * «Hay una versión nueva» nunca le salía a ningún comercio. Ningún paquete de las tres apps sube sin
 * «0.1.<compilación>».
 */
describe('C-VERSION-VISIBLE-EN-LA-SUBIDA: la versión visible lleva el número de compilación', () => {
  // Como el manifiesto compilado: el atributo y, unos bytes después, su texto.
  const manifiesto = (version) =>
    Buffer.concat([
      Buffer.from('\u0012\u000bversionCode\u001a\u0002'),
      Buffer.from('\u0012\u000bversionName\u001a'),
      Buffer.from([version.length]),
      Buffer.from(`${version}(`),
    ]);
  it('Merchant con 0.1.0 (la de app.json) no sube', () => {
    expect(faltaVersionVisible(manifiesto('0.1.0'), '0.1.36 (36)')).toContain('app.json');
    expect(faltaVersionVisible(manifiesto('0.1.0'), undefined)).toContain('app.json');
  });
  it('si el número del paquete no es el que se anuncia, no sube', () => {
    expect(faltaVersionVisible(manifiesto('0.1.35'), '0.1.36 (36)')).toContain('0.1.35');
    expect(faltaVersionVisible(manifiesto('0.1.36'), '0.1.36 (35)')).toContain('0.1.36');
    expect(faltaVersionVisible(manifiesto('0.1.36'), '36')).toContain('forma');
  });
  it('sin versión en el manifiesto no sube', () => {
    expect(faltaVersionVisible(Buffer.from('nada'), '0.1.36 (36)')).toContain('no dice');
  });
  it('con 0.1.<compilación> sube, en las tres apps', () => {
    expect(versionVisibleDelManifiesto(manifiesto('0.1.36'))).toBe('0.1.36');
    expect(faltaVersionVisible(manifiesto('0.1.36'), '0.1.36 (36)')).toBeNull();
    expect(faltaVersionVisible(manifiesto('0.1.104'), '0.1.104 (104)')).toBeNull();
  });
  it('la subida lo exige con el nombre anunciado (publicar y subir)', async () => {
    const { readFileSync } = await import('node:fs');
    const leer = (r) => readFileSync(new URL(r, import.meta.url), 'utf8');
    expect(leer('./sin-franja.mjs')).toContain('faltaVersionVisible(manifiesto, nombre)');
    expect(leer('./publicar-google-play.mjs')).toContain('exigirSinFranja(paquete, aab, nombre)');
    expect(leer('./subir-google-play.mjs')).toContain('exigirSinFranja(paquete, aab, nombre)');
  });
});
