import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sonidosDeclarados, sonidosQueFaltan } from './guardia-nube.mjs';

const raiz = join(import.meta.dirname, '../..');
const APPS = ['cliente', 'repartidor', 'restaurante'];

/**
 * C-SONIDOS-EN-EL-PAQUETE (27 dic 2026) — todos los países, Android. Divoox se publicó desde el 5 dic
 * con un solo sonido de los suyos: el optimizador quitó los que solo se piden por su nombre.
 */
describe('C-SONIDOS-EN-EL-PAQUETE: ninguna app sale sin sus sonidos', () => {
  it('las tres apps compilan sin podar recursos', () => {
    for (const app of APPS) {
      const { plugins } = JSON.parse(
        readFileSync(join(raiz, 'apps', app, 'app.json'), 'utf8'),
      ).expo;
      const ajustes = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties');
      expect(ajustes[1].android.enableShrinkResourcesInReleaseBuilds, app).toBe(false);
    }
  });

  it('dice por su nombre cada sonido que falta en el paquete', () => {
    for (const app of APPS) {
      const suyos = sonidosDeclarados(app, raiz);
      expect(suyos.length).toBeGreaterThan(3);
      const panico = suyos.filter((s) => s.nombre === 'panico.wav');
      expect(panico).toHaveLength(1);
      expect(
        sonidosQueFaltan(
          suyos,
          panico.map((s) => s.bytes),
        ),
      ).toEqual(suyos.map((s) => s.nombre).filter((n) => n !== 'panico.wav'));
      expect(
        sonidosQueFaltan(
          suyos,
          suyos.map((s) => s.bytes),
        ),
      ).toEqual([]);
    }
  });

  it('se revisa al compilar y al subir', () => {
    for (const guion of ['compilar.mjs', 'sin-franja.mjs'])
      expect(readFileSync(join(raiz, 'scripts/tiendas', guion), 'utf8')).toContain(
        'archivoSinSonidos(app,',
      );
  });
});
