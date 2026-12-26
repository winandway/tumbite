// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-AVISO-ARRANQUE-FRIO (26 dic 2026) — todos los países. Un aviso que abre una página dentro de la app
 * («Completa los datos para tu equipo») la abría encima de la pantalla de versión obligatoria o de la de
 * permisos. Lo que bloquea va primero; la página queda guardada y se abre al terminar.
 */
vi.mock('react-native', () => {
  const caja = (p: { children?: ReactNode; testID?: string }) =>
    createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    View: caja,
    ScrollView: caja,
    Pressable: caja,
    ActivityIndicator: () => null,
    Linking: { openURL: vi.fn() },
    Platform: { OS: 'android' },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  };
});
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (p: { children?: ReactNode }) => createElement('div', null, p.children),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock('react-native-webview', () => ({
  WebView: (p: { source: { uri: string } }) =>
    createElement('div', { 'data-testid': 'pagina' }, p.source.uri),
}));
vi.mock('./Hoja', () => ({
  margenAbajoEnHoja: (x: number) => x,
  Modal: (p: { visible?: boolean; testID?: string; children?: ReactNode }) =>
    p.visible ? createElement('div', { 'data-testid': p.testID }, p.children) : null,
}));
vi.mock('./diseno', () => ({
  Icono: () => null,
  Text: (p: { children?: ReactNode }) => createElement('span', null, p.children),
}));
vi.mock('./ui', () => ({
  C: {},
  Boton: (p: { texto: string }) => createElement('button', null, p.texto),
}));
vi.mock('./almacen', () => ({
  almacenTelefono: { leer: async () => null, guardar: async () => undefined },
}));
vi.mock('./sesion', () => ({ useSesion: () => ({ idioma: 'es' }) }));
vi.mock('./version', () => ({ VERSION_APP: { version: '0.1.0', commit: null } }));
vi.mock('./abrirOtraApp', () => ({ abrirOtraApp: vi.fn() }));

import { AvisoVersion } from './AvisoVersion';
import { PantallaPermisos } from './PantallaPermisos';
import { VisorPaginas, abrirPagina } from './PaginaEnApp';
import { revisarActualizacion } from './versionesVistas';

const URL_PAGINA = 'https://ejemplo.test/panel/datos';
beforeEach(() => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      ultima: '0.2.0',
      minima: '0.2.0',
      tienda: { android: 'https://ejemplo.test/tienda', ios: null },
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('la página de un aviso espera a lo que bloquea el uso', () => {
  it('la versión obligatoria va primero; la página se abre al soltarse', async () => {
    let trabajando = false;
    const enCurso = async () => trabajando;
    render(
      createElement(
        Fragment,
        null,
        createElement(AvisoVersion, { app: 'repartidor', enCurso }),
        createElement(VisorPaginas, { idioma: 'es' }),
      ),
    );
    await waitFor(() => screen.getByTestId('aviso-version-obligatorio'));
    act(() => abrirPagina(URL_PAGINA));
    expect(screen.queryByTestId('pagina')).toBeNull();
    // Deja de bloquear (tiene un trabajo en curso): la página guardada sale sola.
    trabajando = true;
    act(() => revisarActualizacion());
    await waitFor(() => expect(screen.getByTestId('pagina').textContent).toBe(URL_PAGINA));
    expect(screen.queryByTestId('aviso-version-obligatorio')).toBeNull();
  });

  it('la pantalla de permisos va primero; la página se abre al tocar «Estoy listo»', () => {
    const pantalla = (visible: boolean) =>
      createElement(
        Fragment,
        null,
        createElement(PantallaPermisos, {
          visible,
          idioma: 'es' as const,
          permisos: [{ titulo: 'Avisos', porque: 'Para las ofertas.' }],
          alAceptar: () => undefined,
        }),
        createElement(VisorPaginas, { idioma: 'es' as const }),
      );
    const r = render(pantalla(true));
    act(() => abrirPagina(URL_PAGINA));
    expect(screen.queryByTestId('pagina')).toBeNull();
    r.rerender(pantalla(false));
    expect(screen.getByTestId('pagina').textContent).toBe(URL_PAGINA);
  });

  it('sin nada que bloquee, la página se abre al momento, como siempre', () => {
    render(createElement(VisorPaginas, { idioma: 'es' }));
    act(() => abrirPagina(URL_PAGINA));
    expect(screen.getByTestId('pagina').textContent).toBe(URL_PAGINA);
  });
});
