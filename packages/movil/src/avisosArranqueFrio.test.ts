// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { Api, Usuario } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-AVISO-ARRANQUE-FRIO (26 dic 2026) — todos los países, las tres apps. Qué pasa con el aviso que abrió
 * la app. El módulo de avisos de mentira se porta como el de verdad (expo-notifications 57.0.24, leído
 * en su código nativo): guarda el último toque hasta que alguien lo borre o muera el proceso, y emite el
 * evento como una tarea APARTE de JavaScript (nunca en medio de otra).
 */
type Toque = {
  actionIdentifier: string;
  notification: {
    date: number;
    request: { identifier: string; content: { data: Record<string, unknown> } };
  };
};
const h = vi.hoisted(() => ({
  sistema: { OS: 'android' },
  ultimo: null as unknown,
  oyentes: new Set<(r: unknown) => void>(),
  alLeer: null as null | (() => void),
}));
const leer = () => {
  const r = h.ultimo;
  const f = h.alLeer;
  h.alLeer = null;
  f?.();
  return r;
};
vi.mock('react-native', () => ({
  Platform: h.sistema,
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  Linking: {},
}));
vi.mock('./almacen', () => ({ almacenTelefono: {} }));
vi.mock('expo-notifications', () => ({
  getLastNotificationResponse: () => leer(),
  getLastNotificationResponseAsync: async () => leer(),
  addNotificationResponseReceivedListener: (f: (r: unknown) => void) => {
    h.oyentes.add(f);
    return { remove: () => h.oyentes.delete(f) };
  },
}));

let n = 0;
const toque = (data: Record<string, unknown>, id = `aviso-${++n}`, date = 1_000 + n): Toque => ({
  actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
  notification: { date, request: { identifier: id, content: { data } } },
});
/** Tocar un aviso, como lo hace el sistema: queda guardado y el evento sale en su propia tarea. */
const tocar = (t: Toque) => {
  h.ultimo = t;
  setTimeout(() => h.oyentes.forEach((f) => f(t)), 0);
};
const respirar = () => act(async () => void (await new Promise((r) => setTimeout(r, 40))));
const persona = (id: string) => ({ id }) as Usuario;

/** Cada prueba es un proceso nuevo de la app: la memoria de la pieza arranca vacía. */
const abrirApp = async () => await import('./avisos');

beforeEach(() => {
  vi.resetModules();
  h.sistema.OS = 'android';
  h.ultimo = null;
  h.alLeer = null;
  h.oyentes.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(cleanup);

describe('hueco 1: el aviso que abrió la app se atiende una sola vez', () => {
  it('al volver a montar la pantalla no se abre otra vez', async () => {
    const { useToqueAviso } = await abrirApp();
    h.ultimo = toque({ tipo: 'papeles' });
    const abrir = vi.fn();
    const uno = renderHook(() => useToqueAviso(abrir));
    await waitFor(() => expect(abrir).toHaveBeenCalledTimes(1));
    uno.unmount();
    renderHook(() => useToqueAviso(abrir));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('un aviso tocado con la app abierta tampoco vuelve al montar la pantalla de nuevo', async () => {
    const { useToqueAviso } = await abrirApp();
    const abrir = vi.fn();
    const uno = renderHook(() => useToqueAviso(abrir));
    await respirar();
    tocar(toque({ tipo: 'flex', rutaId: 'r1' }));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(1);
    uno.unmount();
    renderHook(() => useToqueAviso(abrir));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('al cambiar de idioma (la función del toque es otra) no se abre otra vez, y manda la nueva', async () => {
    const { useToqueAviso } = await abrirApp();
    h.ultimo = toque({ tipo: 'papeles' });
    const es = vi.fn();
    const en = vi.fn();
    const r = renderHook(({ f }) => useToqueAviso(f), { initialProps: { f: es } });
    await waitFor(() => expect(es).toHaveBeenCalledTimes(1));
    r.rerender({ f: en });
    await respirar();
    expect(en).not.toHaveBeenCalled();
    tocar(toque({ tipo: 'papeles' }));
    await waitFor(() => expect(en).toHaveBeenCalledTimes(1));
    expect(es).toHaveBeenCalledTimes(1);
  });

  it('un pánico visto por una cuenta no se marca otra vez con la cuenta que entra después', async () => {
    const { usePanicoVisto } = await abrirApp();
    h.ultimo = toque({ tipo: 'panico', panicoId: 'p1' });
    const pedir = vi.fn(async () => undefined);
    const api = { pedir } as unknown as Api;
    const r = renderHook(({ u }) => usePanicoVisto(api, u), {
      initialProps: { u: null as Usuario | null },
    });
    await respirar();
    expect(pedir).not.toHaveBeenCalled();
    // La sesión termina de leerse: ahora sí. Este toque esperó; no puede haberse borrado.
    r.rerender({ u: persona('a') });
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1));
    r.rerender({ u: null });
    await respirar();
    r.rerender({ u: persona('b') });
    await respirar();
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('si el mismo toque llega guardado y como evento, se atiende una vez', async () => {
    const { useToqueAviso } = await abrirApp();
    const t = toque({ tipo: 'papeles' });
    // Android guarda el toque y encola el evento; la app lo lee antes de que el evento salga.
    h.ultimo = t;
    h.alLeer = () => void setTimeout(() => h.oyentes.forEach((f) => f(t)), 0);
    const abrir = vi.fn();
    renderHook(() => useToqueAviso(abrir));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('dos avisos distintos con el mismo identificador (el de «viaje sin iniciar») abren los dos', async () => {
    const { useToqueAviso } = await abrirApp();
    const abrir = vi.fn();
    renderHook(() => useToqueAviso(abrir));
    await respirar();
    tocar(toque({ tipo: 'viaje' }, 'divoox-viaje-sin-iniciar', 10));
    await respirar();
    tocar(toque({ tipo: 'viaje' }, 'divoox-viaje-sin-iniciar', 20));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(2);
  });
});

describe('hueco 2: entre leer el aviso inicial y escuchar los nuevos no se pierde un toque', () => {
  // En VERDE también antes del arreglo: el evento es una tarea aparte y el oyente ya está puesto.
  it('un toque justo después de leer el inicial llega', async () => {
    const { useToqueAviso } = await abrirApp();
    h.alLeer = () => tocar(toque({ tipo: 'papeles' }));
    const abrir = vi.fn();
    renderHook(() => useToqueAviso(abrir));
    await respirar();
    expect(abrir).toHaveBeenCalledTimes(1);
  });
});

describe('hueco 3: el destino espera a que se pueda usar la app', () => {
  // En VERDE también antes: el toque sigue guardado hasta que la pantalla que lo atiende se monta.
  it('si primero hay que entrar o confirmar el celular, el destino se abre después', async () => {
    const { usePanicoVisto, useToqueAviso } = await abrirApp();
    h.ultimo = toque({ tipo: 'papeles' });
    const api = { pedir: vi.fn(async () => undefined) } as unknown as Api;
    const r = renderHook(({ u }) => usePanicoVisto(api, u), {
      initialProps: { u: null as Usuario | null },
    });
    await respirar();
    r.rerender({ u: persona('a') });
    await respirar();
    const abrir = vi.fn();
    renderHook(() => useToqueAviso(abrir));
    await waitFor(() => expect(abrir).toHaveBeenCalledWith({ tipo: 'papeles' }));
  });

  it('en la versión web, la sesión no se queda con el destino de la pantalla', async () => {
    h.sistema.OS = 'web';
    const { usePanicoVisto, useToqueAviso } = await abrirApp();
    const datos = { tipo: 'papeles' };
    window.history.replaceState(null, '', `/?aviso=${encodeURIComponent(JSON.stringify(datos))}`);
    const api = { pedir: vi.fn(async () => undefined) } as unknown as Api;
    const r = renderHook(({ u }) => usePanicoVisto(api, u), {
      initialProps: { u: null as Usuario | null },
    });
    r.rerender({ u: persona('a') });
    const abrir = vi.fn();
    const uno = renderHook(() => useToqueAviso(abrir));
    expect(abrir).toHaveBeenCalledExactlyOnceWith(datos);
    expect(window.location.search).toBe('');
    uno.unmount();
    renderHook(() => useToqueAviso(abrir));
    expect(abrir).toHaveBeenCalledTimes(1);
  });
});
