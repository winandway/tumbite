import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(__dirname, '../../..');
const json = (r: string) => JSON.parse(readFileSync(join(raiz, r), 'utf8'));
type Android = Record<string, unknown> & { extraProguardRules?: string };

/**
 * C-DRIVER-R8 (24 dic 2026, Richard) — todos los países · Driver Android. Google Play pide 25 % de
 * optimización, ofuscación y reducción desde febrero de 2027; Driver 0.1.188 marcaba 1 % de
 * ofuscación. En rojo antes: Driver no tenía el optimizador (R8) configurado.
 */
describe('C-DRIVER-R8: Driver se compila optimizado sin perder lo que se busca por nombre', () => {
  const app = json('apps/repartidor/app.json').expo;
  const plugins = app.plugins as (string | [string, { android?: Android }])[];
  const android = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties')?.[1] as
    { android?: Android } | undefined;

  it('R8 va encendido y con memoria para terminar', () => {
    expect(android?.android?.enableMinifyInReleaseBuilds).toBe(true);
    expect(plugins).toContain('../../plugins/gradle-memoria');
    expect(json('apps/repartidor/package.json').dependencies['expo-build-properties']).toBe(
      json('apps/cliente/package.json').dependencies['expo-build-properties'],
    );
  });

  it('los sonidos no se podan: se piden por nombre desde JavaScript y R8 no los ve usados', () => {
    expect(android?.android?.enableShrinkResourcesInReleaseBuilds).toBe(false);
  });

  it('conserva el SDK de Meta y las clases que el rastreo levanta por su nombre', () => {
    const reglas = String(android?.android?.extraProguardRules);
    expect(reglas).toContain('-keep class com.facebook.** { *; }');
    // Todo Class.forName("…") del plugin tiene su regla: una clase nueva sin regla rompe aquí.
    const plugin = readFileSync(join(raiz, 'plugins/rastreo-fondo-android.js'), 'utf8');
    const clases = [...plugin.matchAll(/Class\.forName\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(clases.length).toBeGreaterThanOrEqual(2);
    for (const c of clases) expect(reglas).toContain(`-keep class ${c} { *; }`);
  });

  it('conserva el cargador que revive la app sin pantalla: Expo lo levanta por el nombre del manifiesto', () => {
    // Visto en el emulador el 24 dic 2026: sin la regla, «Cannot initialize app loader» en el registro y
    // nada a la vista; la ubicación no se entrega cuando el sistema cerró la app.
    const reglas = String(android?.android?.extraProguardRules);
    expect(reglas).toContain(
      '-keep class expo.modules.adapters.react.apploader.RNHeadlessAppLoader { *; }',
    );
  });
});
