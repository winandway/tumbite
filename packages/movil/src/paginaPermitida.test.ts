import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guionSoloLaPagina, paginaDe, puedeSalirAfuera, sigueEnLaPagina } from './paginaPermitida';

/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, segunda pasada del auditor de tiendas) — todos los países. El
 * visor de páginas de la app que lo pide muestra solo la página abierta: desde los términos, la
 * privacidad o la configuración sin menú no se pasea por el resto del sitio (comida, guías, Flex,
 * el panel). Cualquier otro enlace sale al navegador del teléfono.
 */
const SITIO = 'https://sitio.example';
const PUENTE = `${SITIO}/datos/cuentas/puente/abc123?a=${encodeURIComponent('/panel/settings?vista=app')}`;

describe('C-IPHONE-SOLO-VIAJES: el visor muestra solo la página que la app abrió', () => {
  it('la página es el origen y la ruta; el puente de sesión cuenta como su destino', () => {
    expect(paginaDe(`${SITIO}/privacy?x=1#abajo`)).toBe(`${SITIO}/privacy`);
    expect(paginaDe(`${SITIO}/es/terms/`)).toBe(`${SITIO}/es/terms`);
    expect(paginaDe(PUENTE)).toBe(`${SITIO}/panel/settings`);
    expect(paginaDe('mailto:alguien@sitio.example')).toBeNull();
    expect(paginaDe('no es una dirección')).toBeNull();
    // Un puente nunca vale para salir del sitio.
    expect(
      paginaDe(`${SITIO}/datos/cuentas/puente/x?a=${encodeURIComponent('//otro.example/p')}`),
    ).toBeNull();
  });

  it('quedarse es la misma página; lo demás del sitio y lo de afuera no', () => {
    expect(sigueEnLaPagina(`${SITIO}/privacy`, `${SITIO}/privacy#datos`)).toBe(true);
    expect(sigueEnLaPagina(PUENTE, PUENTE)).toBe(true);
    expect(sigueEnLaPagina(PUENTE, `${SITIO}/panel/settings?vista=app`)).toBe(true);
    for (const otra of [
      '/',
      '/docs',
      '/flex',
      '/panel',
      '/panel/business',
      '/restaurants',
      '/terms',
    ])
      expect(sigueEnLaPagina(`${SITIO}/privacy`, `${SITIO}${otra}`), otra).toBe(false);
    expect(sigueEnLaPagina(PUENTE, `${SITIO}/panel`)).toBe(false);
    expect(sigueEnLaPagina(`${SITIO}/privacy`, 'https://otro.example/privacy')).toBe(false);
  });

  it('afuera solo salen páginas web, correos y teléfonos', () => {
    expect(puedeSalirAfuera(`${SITIO}/docs`)).toBe(true);
    expect(puedeSalirAfuera('mailto:alguien@sitio.example')).toBe(true);
    expect(puedeSalirAfuera('javascript:alert(1)')).toBe(false);
    expect(puedeSalirAfuera('file:///etc/passwd')).toBe(false);
  });

  /** Corre el guion como lo haría la página y devuelve qué pasa al tocar un enlace. */
  function tocar(abierta: string, enPagina: string, href: string) {
    let alTocar: (ev: unknown) => void = () => undefined;
    const mensajes: string[] = [];
    runInNewContext(guionSoloLaPagina(abierta), {
      URL,
      location: { href: enPagina },
      document: { addEventListener: (_t: string, f: (ev: unknown) => void) => (alTocar = f) },
      window: { ReactNativeWebView: { postMessage: (m: string) => mensajes.push(m) } },
    });
    let frenado = false;
    const a = { href: new URL(href, enPagina).href, getAttribute: () => href };
    alTocar({
      target: { closest: () => a },
      preventDefault: () => (frenado = true),
      stopImmediatePropagation: () => undefined,
    });
    return { frenado, afuera: mensajes.map((m) => JSON.parse(m).afuera as string) };
  }

  it('dentro de la página, un enlace a otra parte del sitio no navega: se manda afuera', () => {
    const privacidad = `${SITIO}/privacy`;
    expect(tocar(privacidad, privacidad, '/docs')).toEqual({
      frenado: true,
      afuera: [`${SITIO}/docs`],
    });
    expect(tocar(privacidad, privacidad, '/')).toEqual({ frenado: true, afuera: [`${SITIO}/`] });
    expect(tocar(privacidad, privacidad, '#datos')).toEqual({ frenado: false, afuera: [] });
    expect(tocar(privacidad, privacidad, '/privacy?x=1')).toEqual({ frenado: false, afuera: [] });
    // Abierta por el puente: la configuración sin menú no deja ir a los términos dentro del visor.
    const ajustes = `${SITIO}/panel/settings?vista=app`;
    expect(tocar(PUENTE, ajustes, '/terms')).toEqual({ frenado: true, afuera: [`${SITIO}/terms`] });
    expect(tocar(PUENTE, ajustes, '/panel/business').frenado).toBe(true);
  });

  it('el visor usa las tres piezas solo cuando la app lo pide, y el proveedor de sesión lo pasa', () => {
    const visor = readFileSync(join(__dirname, 'PaginaEnApp.tsx'), 'utf8').replace(/\s+/g, ' ');
    expect(visor).toContain(
      'injectedJavaScriptBeforeContentLoaded={ soloLaPagina ? guionSoloLaPagina(url) : undefined }',
    );
    expect(visor).toContain(
      "if (!soloLaPagina || pedido.navigationType !== 'click') return true; if (sigueEnLaPagina(url, pedido.url)) return true;",
    );
    expect(visor).toContain('void Linking.openURL(pedido.url); return false;');
    expect(visor).not.toContain("Platform.OS === 'ios'");
    const sesion = readFileSync(join(__dirname, 'sesion.tsx'), 'utf8');
    expect(sesion).toMatch(
      /<VisorPaginas idioma=\{idioma\} soloLaPagina=\{visorSoloLaPagina\} \/>/,
    );
  });
});
