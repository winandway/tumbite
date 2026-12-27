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
const h = vi.hoisted(() => ({ usuario: { id: 'ana' } as { id: string } | null }));
vi.mock('./sesion', () => ({
  useSesion: () => ({ idioma: 'es' }),
  useSesionOpcional: () => ({ idioma: 'es', usuario: h.usuario }),
}));
vi.mock('./version', () => ({ VERSION_APP: { version: '0.1.0', commit: null } }));
vi.mock('./abrirOtraApp', () => ({ abrirOtraApp: vi.fn() }));

import { AvisoVersion } from './AvisoVersion';
import { PantallaPermisos } from './PantallaPermisos';
import { VisorPaginas, abrirPagina, abrirPanel } from './PaginaEnApp';
import { revisarActualizacion } from './versionesVistas';

const URL_PAGINA = 'https://ejemplo.test/panel/datos';
beforeEach(() => {
  h.usuario = { id: 'ana' };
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

/**
 * El servidor de mentira se porta como el de verdad (C-PUENTE-PANEL): cada código sirve 60 segundos y es
 * de la cuenta que lo pidió. `entra` dice si esa dirección todavía deja entrar sin pedir la clave.
 */
const SITIO = 'https://ejemplo.test';
function servidorConCodigos() {
  let ahora = 0;
  const emitidos = new Map<string, number>();
  const pedir = vi.fn(async (_m: 'POST', _ruta: string, cuerpo?: unknown) => {
    const codigo = `codigo-${emitidos.size + 1}`;
    emitidos.set(codigo, ahora);
    const { a } = cuerpo as { a: string };
    return { url: `${SITIO}/datos/cuentas/puente/${codigo}?a=${encodeURIComponent(a)}` };
  });
  return {
    api: { pedir } as unknown as Parameters<typeof abrirPanel>[0],
    pedir,
    pasan: (segundos: number) => {
      ahora += segundos;
    },
    entra: (direccion: string | null) => {
      const emitido = emitidos.get(new URL(direccion ?? '').pathname.split('/').pop() ?? '');
      return emitido !== undefined && ahora - emitido < 60;
    },
  };
}
const conPermisos = (visible: boolean) =>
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
const respirar = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const abrirDatos = (api: Parameters<typeof abrirPanel>[0]) =>
  act(async () => {
    void abrirPanel(api, SITIO, '/panel/team-details', 'es');
  });

describe('la página del panel que espera abre con un código que todavía sirve', () => {
  it('la persona tarda cinco minutos en la pantalla obligatoria: el panel no le pide entrar', async () => {
    const s = servidorConCodigos();
    const r = render(conPermisos(true));
    await abrirDatos(s.api);
    await respirar();
    expect(screen.queryByTestId('pagina')).toBeNull();
    s.pasan(300);
    r.rerender(conPermisos(false));
    await waitFor(() => screen.getByTestId('pagina'));
    const direccion = screen.getByTestId('pagina').textContent;
    expect(decodeURIComponent(direccion ?? '')).toContain('/panel/team-details');
    expect(s.entra(direccion)).toBe(true);
  });

  it('lo obligatorio sale con la página ya abierta: al volver también lleva un código que sirve', async () => {
    const s = servidorConCodigos();
    const r = render(conPermisos(false));
    await abrirDatos(s.api);
    await waitFor(() => screen.getByTestId('pagina'));
    r.rerender(conPermisos(true));
    expect(screen.queryByTestId('pagina')).toBeNull();
    s.pasan(300);
    r.rerender(conPermisos(false));
    await waitFor(() => screen.getByTestId('pagina'));
    expect(s.entra(screen.getByTestId('pagina').textContent)).toBe(true);
  });

  it('sin nada que bloquee, pide un solo código y abre', async () => {
    const s = servidorConCodigos();
    render(conPermisos(false));
    await abrirDatos(s.api);
    await waitFor(() => screen.getByTestId('pagina'));
    await respirar();
    expect(s.pedir).toHaveBeenCalledTimes(1);
    expect(s.entra(screen.getByTestId('pagina').textContent)).toBe(true);
  });
});

describe('la página que espera es de la cuenta que la pidió', () => {
  it.each([
    ['cerrar la sesión y entrar con otra cuenta', [null, { id: 'beto' }]],
    ['cambiar de cuenta de una vez', [{ id: 'beto' }]],
    ['cerrar la sesión y volver a entrar', [null, { id: 'ana' }]],
  ])('al %s, la página guardada se borra', async (_caso, pasos) => {
    const s = servidorConCodigos();
    const r = render(conPermisos(true));
    await abrirDatos(s.api);
    await respirar();
    for (const u of pasos) {
      h.usuario = u;
      r.rerender(conPermisos(true));
    }
    r.rerender(conPermisos(false));
    await respirar();
    expect(screen.queryByTestId('pagina')).toBeNull();
  });

  it('si la sesión se cierra mientras se pide el código, la página no se abre después', async () => {
    let contestar: (v: { url: string }) => void = () => undefined;
    const pedir = () => new Promise((listo) => (contestar = listo));
    const r = render(conPermisos(false));
    await abrirDatos({ pedir } as unknown as Parameters<typeof abrirPanel>[0]);
    h.usuario = null;
    r.rerender(conPermisos(false));
    await act(async () => contestar({ url: `${SITIO}/datos/cuentas/puente/x?a=/panel` }));
    await respirar();
    expect(screen.queryByTestId('pagina')).toBeNull();
  });

  it('la página que la persona está viendo no se le cierra (cambió su contraseña en el panel)', async () => {
    const s = servidorConCodigos();
    const r = render(conPermisos(false));
    await abrirDatos(s.api);
    await waitFor(() => screen.getByTestId('pagina'));
    const direccion = screen.getByTestId('pagina').textContent;
    h.usuario = null;
    r.rerender(conPermisos(false));
    await respirar();
    expect(screen.getByTestId('pagina').textContent).toBe(direccion);
    // Pero si después sale algo obligatorio, ya no se guarda para quien entre.
    r.rerender(conPermisos(true));
    r.rerender(conPermisos(false));
    await respirar();
    expect(screen.queryByTestId('pagina')).toBeNull();
  });

  it('la página pedida por la cuenta que acaba de entrar sí espera y se abre', async () => {
    const s = servidorConCodigos();
    h.usuario = null;
    const r = render(conPermisos(true));
    h.usuario = { id: 'beto' };
    r.rerender(conPermisos(true));
    await abrirDatos(s.api);
    r.rerender(conPermisos(false));
    await waitFor(() => screen.getByTestId('pagina'));
    expect(s.entra(screen.getByTestId('pagina').textContent)).toBe(true);
  });
});
