import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(__dirname, '../../..');
const json = (r: string) => JSON.parse(readFileSync(join(raiz, r), 'utf8'));
type Android = Record<string, unknown>;

/**
 * C-MERCHANT-R8 (24 dic 2026, Richard) — todos los países · Merchant Android. Google Play pide 25 %
 * de optimización, ofuscación y reducción desde febrero de 2027. En rojo antes: Merchant era la
 * única app sin el optimizador (R8) configurado.
 */
describe('C-MERCHANT-R8: Merchant se compila optimizado sin perder sus sonidos', () => {
  const app = json('apps/restaurante/app.json').expo;
  const plugins = app.plugins as (string | [string, { android?: Android }])[];
  const android = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties')?.[1] as
    { android?: Android } | undefined;

  it('R8 va encendido y con memoria para terminar', () => {
    expect(android?.android?.enableMinifyInReleaseBuilds).toBe(true);
    expect(plugins).toContain('../../plugins/gradle-memoria');
    expect(json('apps/restaurante/package.json').dependencies['expo-build-properties']).toBe(
      json('apps/cliente/package.json').dependencies['expo-build-properties'],
    );
  });

  it('los sonidos no se podan: la alarma del pedido se pide por nombre y R8 no la ve usada', () => {
    expect(android?.android?.enableShrinkResourcesInReleaseBuilds).toBe(false);
  });
  // 24 dic 2026, teléfono real: la copia de seguridad automática de Android cierra la app que copia.
  // En Driver cortó el rastreo a los 19 minutos; en Merchant callaría la alarma del pedido nuevo.
  it('Merchant se publica con la copia automática de Android apagada', () => {
    expect(json('apps/restaurante/app.json').expo.android.allowBackup).toBe(false);
  });
});
