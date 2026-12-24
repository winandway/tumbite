import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { visorDeLaApp } from './visorApp';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-A155M Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36';

/** C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026) — todos los países. */
describe('C-CAMILA-IA-SIN-PREGUNTAR: qué página abrió una app por dentro', () => {
  it('con la marca, y también los visores sin marca de las apps ya instaladas', () => {
    expect(visorDeLaApp(`${IPHONE} (KHTML, like Gecko) Mobile/15E148 DivooxApp`)).toBe('ios');
    expect(visorDeLaApp('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) DivooxApp')).toBe('ios');
    expect(visorDeLaApp(`${ANDROID} DivooxApp`)).toBe('android');
    expect(visorDeLaApp(`${IPHONE} (KHTML, like Gecko) Mobile/15E148`)).toBe('ios');
    expect(
      visorDeLaApp(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
      ),
    ).toBe('ios');
    expect(visorDeLaApp(ANDROID)).toBe('android');
    // Un modelo con paréntesis (los Motorola) también es la app.
    for (const modelo of ['moto g(9) play', 'moto e(7) plus'])
      expect(visorDeLaApp(ANDROID.replace('SM-A155M', modelo)), modelo).toBe('android');
  });

  it('un navegador, y el de dentro de Instagram, Facebook o Google, es la web', () => {
    for (const ua of [
      `${IPHONE} (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1`,
      `${IPHONE} (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1`,
      `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Instagram 361.0.0.35.82 (iPhone14,5; iOS 18_1)`,
      `${IPHONE} (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.51.109]`,
      `${ANDROID} Instagram 361.0.0.46.88 Android (34/14)`,
      `${ANDROID} [FB_IAB/FB4A;FBAV/490.0.0.63.82;]`,
      ANDROID.replace('; wv)', ')').replace('Version/4.0 ', ''),
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      '',
      null,
      undefined,
    ])
      expect(visorDeLaApp(ua), String(ua)).toBeNull();
  });

  it('todo visor de las apps que abre una página de nuestro sitio lleva la marca', () => {
    const raiz = join(__dirname, '..', '..', '..');
    const abren: string[] = [];
    for (const base of [
      'packages/movil/src',
      'apps/cliente/src',
      'apps/repartidor/src',
      'apps/restaurante/src',
    ])
      for (const f of readdirSync(join(raiz, base), { recursive: true, encoding: 'utf8' })) {
        if (!f.endsWith('.tsx') || f.endsWith('.test.tsx')) continue;
        const s = readFileSync(join(raiz, base, f), 'utf8');
        for (const visor of s.split(/<WebView\b/).slice(1)) {
          const suyo = visor.slice(0, visor.indexOf('/>'));
          // La verificación anti-robots es una página propia, sin chat: su agente no se toca.
          if (!/\buri:/.test(suyo) || f === 'Turnstile.tsx') continue;
          abren.push(f);
          expect(suyo, `${base}/${f}`).toContain('applicationNameForUserAgent="DivooxApp"');
        }
      }
    expect(abren.length).toBeGreaterThanOrEqual(4);
  });
});
