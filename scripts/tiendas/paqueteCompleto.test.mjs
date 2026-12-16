import { describe, expect, it } from 'vitest';
import { RELLENO_MAPA, faltasDelPaquete } from './guardia-nube.mjs';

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

describe('C-FICHA-ES-US-PROPIA: la ficha en español de Estados Unidos lleva sus propias capturas', () => {
  it('es-US nunca toma las capturas de Latinoamérica', async () => {
    const { IDIOMAS_PLAY } = await import('./idiomasPlay.mjs');
    expect(IDIOMAS_PLAY.get('es-US').capturas).not.toBe(IDIOMAS_PLAY.get('es-419').capturas);
    expect(IDIOMAS_PLAY.get('es-US').capturas).not.toBe(IDIOMAS_PLAY.get('en-US').capturas);
  });
});

describe('C-FICHA-ES-US-PROPIA también en la subida a producción', () => {
  it('publicar-google-play.mjs reparte las capturas con IDIOMAS_PLAY, no por «empieza con es»', async () => {
    const { readFileSync } = await import('node:fs');
    const s = readFileSync(new URL('./publicar-google-play.mjs', import.meta.url), 'utf8');
    expect(s).toContain('IDIOMAS_PLAY.get(language)');
    expect(s).not.toMatch(/startsWith\('es'\)/);
  });
});
