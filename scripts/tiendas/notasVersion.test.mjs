import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { notasConVersion, versionDePlay } from './notas-version.mjs';

describe('C-VERSION-A-LA-VISTA: Google Play dice el número de versión', () => {
  it.each(['com.windoce.tumbite', 'com.windoce.tumbite.driver', 'com.windoce.tumbite.restaurants'])(
    '%s: el mismo número que se lee en la app',
    (p) => expect(versionDePlay(p, 249)).toMatch(/^\d+\.\d+\.249$/),
  );
  it('un paquete ajeno no pasa', () => expect(() => versionDePlay('com.otra', 1)).toThrow());
  it('la versión va en la primera línea, en los dos idiomas', () => {
    expect(notasConVersion('0.1.249', { es: 'Mejoras.', en: 'Improvements.' })).toEqual([
      { language: 'es-419', text: 'Versión 0.1.249\nMejoras.' },
      { language: 'en-US', text: 'Version 0.1.249\nImprovements.' },
    ]);
  });
  it('sin texto va sola, y no se repite si ya estaba', () => {
    expect(notasConVersion('0.1.249')[0].text).toBe('Versión 0.1.249');
    expect(notasConVersion('0.1.249', { es: 'Versión 0.1.249\nX' })[0].text).toBe(
      'Versión 0.1.249\nX',
    );
  });
  it('si pasa del tope de Google, avisa en vez de cortar', () => {
    expect(() => notasConVersion('0.1.249', { es: 'a'.repeat(490) })).toThrow(/500/);
  });
  it.each(['publicar-google-play.mjs', 'borrador-produccion-google-play.mjs'])(
    '%s: los dos caminos a producción las usan, y el tope se mira antes de subir',
    (guion) => {
      const s = readFileSync(`scripts/tiendas/${guion}`, 'utf8');
      expect(s).toMatch(/notasConVersion\(versionDePlay\(paquete, subido\.versionCode\), textos\)/);
      const antes = s.indexOf('notasConVersion(versionDePlay(paquete, 99999), textos)');
      expect(antes).toBeGreaterThan(0);
      expect(antes).toBeLessThan(s.indexOf('subir: true'));
    },
  );
});
