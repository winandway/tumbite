// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { ErrorApi } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LlamadaPorApp } from './LlamadaPorApp';
import { lineaDeEstado, textosLlamada } from './llamadaApp';

/**
 * C-LLAMADA-WEB (27 dic 2026, medido en el emulador: el primer «Contestar» falla 3 de 5) — todos los
 * países. El otro cuelga y vuelve a llamar sin pausa, y aquí se toca «Contestar» antes de que la nueva
 * llegue al teléfono. La pantalla es la real; el servidor y la sala, de mentira.
 */
type P = Record<string, unknown> & { children?: ReactNode };
type Quien = 'cliente' | 'conductor';
const h = vi.hoisted(() => ({
  pedir: vi.fn(),
  refrescar: vi.fn(),
  microfonos: 0,
  conexion: null as null | Promise<void>,
}));
vi.mock('react-native', () => ({
  View: (p: P) => createElement('div', null, p.children),
  Pressable: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, onClick: p.onPress as () => void },
      p.children,
    ),
  Platform: { OS: 'web' },
  Linking: { openURL: vi.fn() },
  Vibration: { vibrate: vi.fn(), cancel: vi.fn() },
}));
vi.mock('./diseno', () => ({
  Icono: () => null,
  Text: (p: P) => createElement('span', { 'data-testid': p.testID }, p.children),
}));
vi.mock('./Hoja', () => ({
  Modal: (p: P) => (p.visible ? createElement('div', null, p.children) : null),
}));
vi.mock('./sesion', () => {
  const api = { pedir: h.pedir };
  return { useSesion: () => ({ api }) };
});
vi.mock('./ui', () => ({ C: {}, Boton: () => null }));
vi.mock('./audioLlamada', () => ({
  empezarAudio: async () => undefined,
  terminarAudio: async () => undefined,
  usarAltavoz: async () => undefined,
  escucharAlOtro: () => () => undefined,
  hayAltavoz: false,
}));
vi.mock('livekit-client', () => ({
  RoomEvent: new Proxy({}, { get: (_t, k) => k }),
  Room: class {
    remoteParticipants = new Map([['otro', {}]]);
    localParticipant = {
      trackPublications: new Map(),
      setMicrophoneEnabled: async (si: boolean) => {
        if (si) h.microfonos += 1;
      },
    };
    on() {
      return this;
    }
    async connect() {
      await h.conexion;
    }
    async disconnect() {
      return undefined;
    }
  },
}));

const pantalla = (entrante: string | null, de: Quien = 'cliente') =>
  createElement(LlamadaPorApp, {
    viajeId: 'v1',
    ruta: '/r',
    soy: 'conductor',
    idioma: 'es',
    alCambiar: h.refrescar,
    llamada: { disponible: true, entrante: entrante ? { id: entrante, de } : null },
  });
const pasa = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const tocar = async (id: string) => {
  fireEvent.click(screen.getByTestId(id));
  await pasa();
};
const linea = () => screen.queryByTestId('llamada-app-estado')?.textContent ?? null;
const suena = () => screen.queryByTestId('llamada-app-contestar') !== null;
const contestadas = () =>
  h.pedir.mock.calls
    .map((c) => String(c[1]))
    .filter((r) => r.endsWith('/contestar'))
    .map((r) => r.split('/')[2]);
/** Las llamadas cerradas contestan 409, como el servidor de verdad. */
const servidor = (cerradas: string[], otro: Error | null = null) =>
  h.pedir.mockImplementation((_m: string, ruta: string) => {
    const [, , id, accion] = ruta.split('/');
    if (accion !== 'contestar') return Promise.resolve({ estado: 'colgada' });
    if (cerradas.includes(id!))
      return Promise.reject(otro ?? new ErrorApi('Esa llamada ya terminó.', 409));
    return Promise.resolve({
      llamada: { id, estado: 'en_curso', url: 'u', token: 't', sala: 's' },
    });
  });
/** Suena L1, el otro ya colgó, y se toca «Contestar». */
const contestarLaCerrada = async () => {
  const v = render(pantalla('L1'));
  await tocar('llamada-app-contestar');
  return v;
};

let avisos: { mock: { calls: unknown[][] } };
const registro = () => avisos.mock.calls.map((c) => c.join(' '));
beforeEach(() => {
  vi.useFakeTimers();
  servidor(['L1']);
  avisos = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  h.pedir.mockReset();
  h.refrescar.mockReset();
  h.microfonos = 0;
  h.conexion = null;
});

describe('C-LLAMADA-WEB · contestar cuando el otro colgó y volvió a llamar', () => {
  it('tocó antes de que llegara la nueva: refresca, espera y la contesta una sola vez', async () => {
    const v = await contestarLaCerrada();
    expect(h.refrescar).toHaveBeenCalled();
    expect(linea()).toBe('Conectando…');
    v.rerender(pantalla(null));
    await pasa(3000);
    // Mientras espera, el micrófono sigue apagado.
    expect(h.microfonos).toBe(0);
    v.rerender(pantalla('L2'));
    await pasa(200);
    expect(contestadas()).toEqual(['L1', 'L2']);
    expect(h.microfonos).toBe(1);
    expect(linea()).toMatch(/^En llamada/);
    await pasa(9000);
    expect(contestadas()).toEqual(['L1', 'L2']);
  });

  it('la nueva ya estaba cuando llegó el 409: la contesta enseguida', async () => {
    let cerrar!: () => void;
    const tarda = new Promise<void>((ok) => (cerrar = ok));
    const responder = h.pedir.getMockImplementation()!;
    h.pedir.mockImplementation(async (m: string, ruta: string) => {
      if (ruta === '/r/L1/contestar') await tarda;
      return responder(m, ruta);
    });
    const v = await contestarLaCerrada();
    v.rerender(pantalla('L2'));
    await pasa();
    cerrar();
    await pasa();
    expect(contestadas()).toEqual(['L1', 'L2']);
    expect(h.microfonos).toBe(1);
  });

  it('colgar o salir durante la espera la corta: no contesta la nueva ni abre el micrófono', async () => {
    for (const como of ['colgar', 'salir']) {
      const v = await contestarLaCerrada();
      await pasa(1000);
      expect(linea(), como).toBe('Conectando…');
      if (como === 'colgar') {
        await tocar('llamada-app-colgar');
        v.rerender(pantalla('L2'));
      } else v.unmount();
      await pasa(10_000);
      expect(contestadas(), como).toEqual(['L1']);
      expect(h.microfonos, como).toBe(0);
      // Ya colgó: la nueva suena como cualquiera, la pantalla no sigue «Conectando…».
      if (como === 'colgar') expect(suena()).toBe(true);
      cleanup();
      h.pedir.mockClear();
    }
  });

  it('nadie vuelve a llamar: a los 8 segundos dice que terminó, sin culpar al internet', async () => {
    await contestarLaCerrada();
    await pasa(7500);
    expect(linea()).toBe('Conectando…');
    await pasa(1000);
    expect(linea()).toBe('Llamada terminada.');
    expect(h.microfonos).toBe(0);
  });

  it('la nueva llega tarde: suena, no se contesta sola', async () => {
    const v = await contestarLaCerrada();
    v.rerender(pantalla(null));
    await pasa(8500);
    expect(linea()).toBe('Llamada terminada.');
    v.rerender(pantalla('L2'));
    await pasa(100);
    expect(suena()).toBe(true);
    expect(contestadas()).toEqual(['L1']);
  });

  it('si la nueva es de otra persona, suena; no se contesta sola', async () => {
    const v = await contestarLaCerrada();
    v.rerender(pantalla('L2', 'conductor'));
    await pasa(300);
    expect(suena()).toBe(true);
    expect(contestadas()).toEqual(['L1']);
    expect(h.microfonos).toBe(0);
  });

  it('si la nueva también se cerró, no insiste: dice que terminó', async () => {
    servidor(['L1', 'L2']);
    const v = await contestarLaCerrada();
    v.rerender(pantalla('L2'));
    await pasa(300);
    expect(contestadas()).toEqual(['L1', 'L2']);
    expect(linea()).toBe('Llamada terminada.');
  });

  it('si falla por otra cosa y hay otra sonando, suena esa; la que falló no vuelve a sonar', async () => {
    let caer!: () => void;
    const tarda = new Promise<void>((ok) => (caer = ok));
    h.pedir.mockImplementation(async (_m: string, ruta: string) => {
      if (!ruta.endsWith('/contestar')) return { estado: 'colgada' };
      await tarda;
      throw new ErrorApi('ups', 500);
    });
    const v = await contestarLaCerrada();
    v.rerender(pantalla('L2'));
    caer();
    await pasa(100);
    expect(suena()).toBe(true);
    cleanup();
    await contestarLaCerrada();
    await pasa(100);
    expect(suena()).toBe(false);
    expect(linea()).toMatch(/No pudimos conectar/);
  });

  it('deja en el registro el 409 y cómo acabó, solo con seis caracteres de la llamada', async () => {
    const [A, B] = ['a1b2c3-larga-uno', 'd4e5f6-larga-dos'];
    servidor([A!]);
    for (const [nueva, final] of [
      [B!, 'llamada: d4e5f6 nueva, contestada'],
      [null, 'llamada: a1b2c3 la nueva no llegó'],
    ] as [string | null, string][]) {
      avisos.mock.calls.length = 0;
      const v = render(pantalla(A!));
      await tocar('llamada-app-contestar');
      v.rerender(pantalla(nueva));
      await pasa(8500);
      expect(registro()).toEqual(['llamada: a1b2c3 contestar → 409', final]);
      cleanup();
    }
  });

  it('«Conectando…» hasta que conecta; el reloj empieza ahí', async () => {
    servidor([]);
    let conectar!: () => void;
    h.conexion = new Promise<void>((ok) => (conectar = ok));
    await contestarLaCerrada();
    await pasa(5000);
    expect(linea()).toBe('Conectando…');
    conectar();
    await pasa(1000);
    expect(linea()).toMatch(/^En llamada · 00:0[01]$/);
    const en = textosLlamada('en');
    expect(lineaDeEstado({ tipo: 'en_curso', id: 'x', desde: null }, en, 0)).toBe('Connecting…');
  });

  it('en la ruta de Flex la pieza sigue montada al contestar: la lectura siguiente no corta', () => {
    const s = readFileSync(join(__dirname, '../../../apps/repartidor/src/flex/MiRuta.tsx'), 'utf8');
    expect(s).toContain('.filter(([, c]) => c.llamada.disponible)');
    expect(s).not.toContain('.filter(([, c]) => c.llamada.entrante)');
  });
});
