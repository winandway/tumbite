// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { enAppIos } from './enAppIos';
import { Sitio } from './Sitio';

// El chat real habla con el servidor; aquí basta saber si la página lo monta.
vi.mock('./ChatSoporte', () => ({
  ChatSoporte: () => <div data-testid="chat-soporte-montado" />,
}));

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

  it('la página carga el script y el CSS esconde las tiendas de otra plataforma', () => {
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
  });
});

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple a Divoox Merchant) — todos los países.
 * La web dentro de la app es la MISMA en todos los aparatos: el chat de ayuda se monta también dentro
 * de la app de iPhone (pide su permiso de IA antes de mandar nada, C-PERMISO-IA-CHAT). Solo los
 * enlaces a otra tienda se esconden en iPhone (regla 2.3.10 de Apple).
 */
describe('C-MERCHANT-SIN-DORMIDOS: el chat de ayuda no se esconde por aparato', () => {
  afterEach(() => document.documentElement.classList.remove('en-app-ios'));

  it('dentro de la app de iPhone la página monta el chat igual que en Android y en el navegador', () => {
    for (const ua of [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Mobile DivooxApp',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit DivooxApp',
      'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile DivooxApp',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',
    ]) {
      correr(ua);
      const { unmount } = render(
        <Sitio idioma="es" cambiar={() => undefined}>
          <p>contenido</p>
        </Sitio>,
      );
      expect(screen.getAllByTestId('chat-soporte-montado'), ua).toHaveLength(1);
      unmount();
    }
  });

  it('ni el guion ni la página deciden el chat por aparato', () => {
    expect(script).not.toMatch(/chat/i);
    const sitio = readFileSync(join(__dirname, 'Sitio.tsx'), 'utf8');
    expect(sitio).not.toMatch(/enAppIos\(\)/);
    expect(sitio).toContain('<ChatSoporte idioma={idioma} />');
  });
});
