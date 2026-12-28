// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-ENTRAR-CON-VIAJE (27 dic 2026) — todos los países. Al entrar con un viaje en curso, la portada abre
 * el viaje encima de «Entrar» y después contesta la puerta del celular. El «atrás» de «Entrar» quitaba
 * el viaje y dejaba la pantalla en blanco. Aquí corren la pantalla y el gancho de verdad sobre la pila
 * de pantallas de verdad (la de expo-router); solo son de mentira la sesión, la puerta y la red.
 */
type Ruta = { key: string; name: string; params?: object };
type Pila = { key: string; index: number; routes: Ruta[] };
type Accion = { type: string; payload?: object; target?: string; source?: string };
type Enrutador = {
  getInitialState: (o: object) => Pila;
  getStateForAction: (p: Pila, a: Accion, o: object) => Pila | null;
};

const m = vi.hoisted(() => ({
  usuario: null as object | null,
  puertaLista: false,
  dispatch: (() => undefined) as (a: Accion) => void,
  getState: (): unknown => undefined,
  canGoBack: (): boolean => false,
  llave: '',
}));
const ir = (type: string, name: string, params?: object) =>
  m.dispatch({ type, payload: { name, params } });
const nombreDe = (r: string | { pathname: string }) =>
  (typeof r === 'string' ? r : r.pathname).slice(1) || 'index';

vi.mock('expo-router', () => ({
  router: {
    push: (r: string | { pathname: string; params?: object }) =>
      ir('PUSH', nombreDe(r), typeof r === 'string' ? undefined : r.params),
    replace: (r: string) => ir('REPLACE', nombreDe(r)),
    back: () => m.dispatch({ type: 'GO_BACK' }),
    canGoBack: () => m.canGoBack(),
  },
  useLocalSearchParams: () => ({}),
  useRoute: () => ({ key: m.llave }),
  useNavigation: () => ({ dispatch: (a: Accion) => m.dispatch(a), getState: () => m.getState() }),
}));
vi.mock('@tumbite/movil', () => ({
  useSesion: () => ({ usuario: m.usuario }),
  Acceso: () => createElement('p', null, 'formulario'),
  PuertaTelefono: ({ children }: { children: unknown }) =>
    m.puertaLista ? children : createElement('p', null, 'esperando'),
}));

const requerir = createRequire(import.meta.url);
const { StackRouter } = requerir('expo-router/build/react-navigation/routers/StackRouter.js') as {
  StackRouter: (o: object) => Enrutador;
};

describe('C-ENTRAR-CON-VIAJE: entrar con un viaje en curso', () => {
  const opciones = {
    routeNames: ['index', 'sign-in', 'ride'],
    routeParamList: {},
    routeGetIdList: {},
  };
  const enrutador = StackRouter({});
  let pila: Pila;
  let cerrar = () => {};

  const nombres = () => pila.routes.map((r) => r.name);
  const tick = () => act(() => new Promise<void>((ok) => setTimeout(ok, 0)));

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.resetModules();
    m.usuario = null;
    m.puertaLista = false;
    pila = enrutador.getInitialState(opciones);
    m.canGoBack = () => pila.index > 0;
    m.getState = () => pila;
    m.dispatch = (a) => {
      pila = enrutador.getStateForAction(pila, a, opciones) ?? pila;
    };
  });
  afterEach(() => act(() => cerrar()));

  /** La portada con el gancho del viaje y «Entrar» encima, como las monta la app. */
  async function abrir(inicial: string[]) {
    pila = enrutador.getInitialState(opciones);
    if (inicial[0] !== 'index') ir('REPLACE', inicial[0]!);
    for (const n of inicial.slice(1)) ir('PUSH', n);
    m.llave = pila.routes.find((r) => r.name === 'sign-in')?.key ?? '';
    const { default: Entrar } = await import('./app/sign-in');
    const { useVolverAlViaje } = await import('./viajes/useVolverAlViaje');
    const contestar: ((v: unknown) => void)[] = [];
    const api = { pedir: () => new Promise((ok) => contestar.push(ok)) };
    const Portada = () => {
      useVolverAlViaje(api as never, Boolean(m.usuario));
      return null;
    };
    const raiz = createRoot(document.createElement('div'));
    cerrar = () => raiz.unmount();
    const pintar = () =>
      act(async () =>
        raiz.render(
          createElement(
            'div',
            null,
            inicial.includes('index') ? createElement(Portada, { key: 'p' }) : null,
            nombres().includes('sign-in') ? createElement(Entrar, { key: 'e' }) : null,
          ),
        ),
      );
    await pintar();
    return {
      entra: async () => {
        m.usuario = { id: 'u1' };
        await pintar();
        await tick();
      },
      contestaElViaje: async (viaje: object | null) => {
        contestar.forEach((f) => f({ viaje }));
        await tick();
        await pintar();
      },
      contestaLaPuerta: async () => {
        m.puertaLista = true;
        await pintar();
        await tick();
      },
    };
  }
  const viaje = { id: 'v1', estado: 'en_curso', servicio: 'carro' };

  it('el viaje se abre antes de que conteste la puerta: queda el viaje, no «Entrar» en blanco', async () => {
    const app = await abrir(['index', 'sign-in']);
    await app.entra();
    await app.contestaElViaje(viaje);
    expect(nombres()).toEqual(['index', 'sign-in', 'ride']);
    await app.contestaLaPuerta();
    expect(nombres()).toEqual(['index', 'ride']);
    expect(pila.routes[pila.index]?.params).toEqual({ servicio: 'carro' });
  });

  it('la puerta contesta antes que el viaje: también termina en el viaje', async () => {
    const app = await abrir(['index', 'sign-in']);
    await app.entra();
    await app.contestaLaPuerta();
    expect(nombres()).toEqual(['index']);
    await app.contestaElViaje(viaje);
    expect(nombres()).toEqual(['index', 'ride']);
  });

  it('C-LLAMADA-WEB: si un aviso ya abrió su viaje, la portada no abre otro encima', async () => {
    const app = await abrir(['index']);
    await app.entra();
    ir('PUSH', 'ride', { viaje: 'viaje-0001', servicio: 'moto' });
    await app.contestaElViaje(viaje);
    expect(nombres()).toEqual(['index', 'ride']);
  });

  it('sin viaje, vuelve a la portada como siempre', async () => {
    const app = await abrir(['index', 'sign-in']);
    await app.entra();
    await app.contestaElViaje(null);
    await app.contestaLaPuerta();
    expect(nombres()).toEqual(['index']);
  });

  it('si «Entrar» es la primera pantalla, la cambia por la portada', async () => {
    const app = await abrir(['sign-in']);
    await app.entra();
    await app.contestaLaPuerta();
    expect(nombres()).toEqual(['index']);
  });

  it('un aviso tocado abre el viaje sobre «Entrar» abierta sola: tampoco queda en blanco', async () => {
    const app = await abrir(['sign-in']);
    await app.entra();
    ir('PUSH', 'ride');
    await app.contestaLaPuerta();
    expect(nombres()).toEqual(['index', 'ride']);
  });

  it('las dos portadas y las dos pantallas de entrar usan estas mismas piezas', () => {
    const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');
    for (const r of ['Inicio.tsx', 'soloViajes/InicioViajes.tsx'])
      expect(leer(r), r).toContain('useVolverAlViaje(api, Boolean(usuario))');
    expect(leer('app-viajes/sign-in.tsx')).toContain("from '../app/sign-in'");
  });
});
