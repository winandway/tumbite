// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { enAppIos } from './enAppIos';

const script = readFileSync(join(__dirname, '..', '..', 'public', 'app-ios.js'), 'utf8');
const correr = (ua: string) => {
  document.documentElement.classList.remove('en-app-ios');
  vm.runInNewContext(script, { navigator: { userAgent: ua }, document });
};

/** C-IOS-WEB-SIN-PLAY (6 dic 2026) — todos los países. */
describe('C-IOS-WEB-SIN-PLAY', () => {
  afterEach(() => document.documentElement.classList.remove('en-app-ios'));

  it('solo la app de iPhone marca la página', () => {
    correr('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Mobile DivooxApp');
    expect(enAppIos()).toBe(true);
    // El iPad pide las páginas como «Macintosh»: con la marca de la app también cuenta.
    correr('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit DivooxApp');
    expect(enAppIos()).toBe(true);
    correr('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15');
    expect(enAppIos()).toBe(false);
    correr('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile DivooxApp');
    expect(enAppIos()).toBe(false);
    correr('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1');
    expect(enAppIos()).toBe(false);
  });

  it('la página carga el script, el CSS esconde las tiendas y el chat no se monta', () => {
    const raiz = join(__dirname, '..', '..');
    expect(readFileSync(join(raiz, 'index.html'), 'utf8')).toContain('src="/app-ios.js"');
    const css = readFileSync(join(__dirname, 'portada.css'), 'utf8');
    for (const regla of [
      "a[href*='play.google.com']",
      "a[href='/download']",
      '.pie-tienda',
      '.cabecera-tienda',
    ])
      expect(css).toContain('html.en-app-ios ' + regla);
    expect(readFileSync(join(__dirname, 'Sitio.tsx'), 'utf8')).toContain(
      '{enAppIos() ? null : <ChatSoporte',
    );
  });
});
