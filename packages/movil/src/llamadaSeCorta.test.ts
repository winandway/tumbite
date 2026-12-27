// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LlamadaPorApp } from './LlamadaPorApp';

/**
 * C-LLAMADA-WEB (27 dic 2026, todos los países): colgar o salir de la pantalla corta la llamada aunque
 * todavía esté en camino, y ningún micrófono queda abierto. La pantalla es la real; la sala, de mentira.
 */
type P = Record<string, unknown> & { children?: ReactNode };
type SalaFalsa = {
  oyen: Map<string, (x?: unknown) => void>;
  conectada: boolean;
  micro: boolean;
};
const h = vi.hoisted(() => ({
  salas: [] as unknown[],
  pedir: vi.fn(),
  conexion: null as null | Promise<void>,
  permiso: null as null | Promise<void>,
}));
const salas = h.salas as SalaFalsa[];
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
  Text: (p: P) => createElement('span', null, p.children),
}));
vi.mock('./Hoja', () => ({
  Modal: (p: P) => (p.visible ? createElement('div', null, p.children) : null),
}));
vi.mock('./sesion', () => ({ useSesion: () => ({ api: { pedir: h.pedir } }) }));
vi.mock('./ui', () => ({
  C: {},
  Boton: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, onClick: p.alTocar as () => void },
      String(p.texto),
    ),
}));
vi.mock('./audioLlamada', async () => await vi.importActual('./audioLlamada.web'));
vi.mock('livekit-client', () => ({
  RoomEvent: new Proxy({}, { get: (_t, k) => k }),
  Room: class {
    oyen = new Map<string, (x?: unknown) => void>();
    conectada = false;
    micro = false;
    canPlaybackAudio = true;
    remoteParticipants = new Map();
    localParticipant = {
      trackPublications: new Map<string, unknown>(),
      setMicrophoneEnabled: async () => {
        await h.permiso;
        this.micro = true;
        const track = { stop: () => (this.micro = false) };
        this.localParticipant.trackPublications.set('voz', { track });
      },
    };
    constructor() {
      h.salas.push(this);
    }
    on(e: string, f: (x?: unknown) => void) {
      this.oyen.set(e, f);
      return this;
    }
    async connect() {
      await h.conexion;
      this.conectada = true;
    }
    // Como la de verdad: al salir de la sala también se apaga el micrófono.
    async disconnect() {
      this.conectada = false;
      this.micro = false;
    }
  },
}));

const RESPUESTA = { llamada: { id: 'L1', estado: 'llamando', url: 'u', token: 't', sala: 's' } };
const tarjeta = (id: string, entrante: { id: string; de: 'cliente' } | null = null) =>
  createElement(LlamadaPorApp, {
    viajeId: id,
    ruta: `/r/${id}`,
    soy: 'conductor',
    idioma: 'es',
    llamada: { disponible: true, entrante, telefonoOtro: null, numerosVisibles: false },
  });
const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
function espera() {
  let abrir!: () => void;
  const promesa = new Promise<void>((ok) => (abrir = ok));
  return { promesa, abrir };
}
const tocar = async (id: string) => {
  fireEvent.click(screen.getAllByTestId(id)[0]!);
  await pausa();
};
const vivas = () => salas.filter((s) => s.conectada || s.micro).length;
const cerradas = () => h.pedir.mock.calls.filter((c) => c[1] === '/r/a/L1/terminar').length;

afterEach(() => {
  cleanup();
  salas.length = 0;
  h.conexion = null;
  h.permiso = null;
  h.pedir.mockReset();
  document.body.innerHTML = '';
});

describe('C-LLAMADA-WEB · colgar o salir corta la llamada en camino', () => {
  const servidorLento = () => {
    const e = espera();
    h.pedir.mockImplementation((_m: string, ruta: string) =>
      ruta === '/r/a' || ruta.endsWith('/contestar')
        ? e.promesa.then(() => RESPUESTA)
        : Promise.resolve({ estado: 'colgada' }),
    );
    return e;
  };
  const servidorListo = () =>
    h.pedir.mockImplementation((_m: string, ruta: string) =>
      Promise.resolve(ruta === '/r/a' ? RESPUESTA : { estado: 'colgada' }),
    );

  it('mientras contesta el servidor: ni al salir ni al colgar se abre la sala, y se cierra allá', async () => {
    for (const cortar of ['salir', 'colgar']) {
      const lento = servidorLento();
      const v = render(tarjeta('a'));
      await tocar('viaje-llamar-app');
      if (cortar === 'salir') v.unmount();
      else await tocar('llamada-app-colgar');
      lento.abrir();
      await pausa();
      expect(vivas(), cortar).toBe(0);
      expect(cerradas(), cortar).toBe(1);
      if (cortar === 'colgar') expect(screen.queryByTestId('llamada-app-silenciar')).toBeNull();
      cleanup();
      h.pedir.mockReset();
    }
  });

  it('con la red lenta, colgar y volver a llamar deja viva la segunda (también si salió y volvió)', async () => {
    for (const como of ['colgar', 'salir']) {
      // Como el servidor de verdad: mientras una suena, a quien vuelve a llamar le devuelve esa misma.
      const vivasAlla = new Set<string>();
      let creadas = 0;
      const lentas: (() => void)[] = [];
      h.pedir.mockImplementation(async (_m: string, ruta: string) => {
        if (ruta === '/r/a') {
          const id = [...vivasAlla][0] ?? `L${(creadas += 1)}`;
          vivasAlla.add(id);
          if (creadas === 1 && lentas.length === 0)
            await new Promise<void>((ok) => lentas.push(ok));
          return { llamada: { ...RESPUESTA.llamada, id } };
        }
        if (ruta.endsWith('/terminar')) {
          vivasAlla.delete(ruta.split('/')[3]!);
          return { estado: 'colgada' };
        }
        return { estado: vivasAlla.has(ruta.split('/')[3]!) ? 'llamando' : 'colgada' };
      });
      const v = render(tarjeta('a'));
      await tocar('viaje-llamar-app');
      if (como === 'salir') {
        v.unmount();
        render(tarjeta('a'));
      } else await tocar('llamada-app-colgar');
      await tocar('viaje-llamar-app');
      lentas[0]!();
      await pausa();
      expect(vivas(), como).toBe(1);
      expect(vivasAlla.size, como).toBe(1);
      await tocar('llamada-app-colgar');
      expect(vivas(), como).toBe(0);
      expect(vivasAlla.size, como).toBe(0);
      cleanup();
      salas.length = 0;
      h.pedir.mockReset();
    }
  });

  it('contestar y salir antes de que responda el servidor tampoco deja nada abierto', async () => {
    const lento = servidorLento();
    const v = render(tarjeta('a', { id: 'L1', de: 'cliente' }));
    await tocar('llamada-app-contestar');
    v.unmount();
    lento.abrir();
    await pausa();
    expect(vivas()).toBe(0);
    expect(cerradas()).toBe(1);
  });

  it('mientras conecta o mientras el teléfono pide permiso del micrófono, colgar lo cierra todo', async () => {
    for (const donde of ['conexion', 'permiso'] as const) {
      servidorListo();
      const e = espera();
      h[donde] = e.promesa;
      render(tarjeta('a'));
      await tocar('viaje-llamar-app');
      await tocar('llamada-app-colgar');
      e.abrir();
      await pausa();
      expect(salas.length, donde).toBe(1);
      expect(vivas(), donde).toBe(0);
      cleanup();
      salas.length = 0;
      h[donde] = null;
    }
  });

  it('la tarjeta que se va no calla la llamada de otra; al colgar sí se suelta la voz', async () => {
    servidorListo();
    render(tarjeta('a'));
    const otra = render(tarjeta('b'));
    await tocar('viaje-llamar-app');
    expect(vivas()).toBe(1);
    const e = document.createElement('audio');
    e.pause = () => undefined;
    act(() =>
      salas[0]!.oyen.get('TrackSubscribed')!({ kind: 'audio', attach: () => e, detach: () => [e] }),
    );
    otra.unmount();
    await pausa();
    expect(document.querySelectorAll('audio').length).toBe(1);
    expect(vivas()).toBe(1);
    await tocar('llamada-app-colgar');
    expect(document.querySelectorAll('audio').length).toBe(0);
    expect(vivas()).toBe(0);
  });
});
