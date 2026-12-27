// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LlamadaPorApp } from './LlamadaPorApp';
import { comoMostrarEnPrimerPlano } from './avisosPrimerPlanoRegla';

/**
 * C-LLAMADA-SUENA (27 dic 2026: 79 de 158 llamadas las colgó quien llamaba sin respuesta) — todos los
 * países. La llamada timbra con la app abierta y calla al instante. La pantalla es la real; la bandeja de
 * avisos de mentira hace lo que expo-notifications 57: lo puesto pasa por el manejador antes de verse.
 */
type P = Record<string, unknown> & { children?: ReactNode };
type Puesto = { request: { identifier: string; content: { data: Record<string, unknown> } } };
const h = vi.hoisted(() => ({
  pedir: vi.fn(),
  abrir: vi.fn(),
  bandeja: [] as unknown[],
  pedidos: [] as { identifier: string; content: Record<string, unknown>; trigger: unknown }[],
  estado: 'active',
  oyentes: new Set<(e: string) => void>(),
  tarda: 0,
  falla: false,
}));
const bandeja = h.bandeja as Puesto[];
/** Llega un aviso con la app abierta: el manejador decide y, si toca, queda sonando en la bandeja. */
const llega = (identifier: string, data: Record<string, unknown>) => {
  const c = comoMostrarEnPrimerPlano(data, h.estado === 'active').comportamiento;
  if (c.shouldShowList) bandeja.push({ request: { identifier, content: { data } } });
  return c;
};
vi.mock('expo-notifications', () => ({
  AndroidNotificationPriority: { MAX: 'max' },
  getPresentedNotificationsAsync: async () => [...h.bandeja],
  scheduleNotificationAsync: async (r: (typeof h.pedidos)[number]) => {
    if (h.falla) throw new Error('sin permiso');
    h.pedidos.push(r);
    const poner = () => llega(r.identifier, r.content.data as Record<string, unknown>);
    if (h.tarda) setTimeout(poner, h.tarda);
    else poner();
  },
  dismissNotificationAsync: async (id: string) => {
    const quedan = bandeja.filter((a) => a.request.identifier !== id);
    bandeja.splice(0, bandeja.length, ...quedan);
  },
}));
vi.mock('react-native', () => ({
  View: (p: P) => createElement('div', null, p.children),
  Pressable: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, onClick: p.onPress as () => void },
      p.children,
    ),
  Platform: { OS: 'android' },
  AppState: {
    get currentState() {
      return h.estado;
    },
    addEventListener: (_: string, f: (e: string) => void) => {
      h.oyentes.add(f);
      return { remove: () => h.oyentes.delete(f) };
    },
  },
  Linking: { openURL: h.abrir },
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
vi.mock('./ui', () => ({
  C: {},
  Boton: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar as () => void }),
}));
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
    remoteParticipants = new Map();
    localParticipant = {
      trackPublications: new Map(),
      setMicrophoneEnabled: async () => undefined,
    };
    on() {
      return this;
    }
    async connect() {
      return undefined;
    }
    async disconnect() {
      return undefined;
    }
  },
}));

let cuenta = 0;
let L = '';
const pantalla = (entrante: string | null, telefonoOtro: string | null = null) =>
  createElement(LlamadaPorApp, {
    viajeId: 'v1',
    ruta: '/r',
    soy: 'conductor',
    idioma: 'es',
    llamada: {
      disponible: true,
      entrante: entrante ? { id: entrante, de: 'cliente' } : null,
      telefonoOtro,
    },
  });
const pasa = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const tocar = async (id: string) => {
  fireEvent.click(screen.getByTestId(id));
  await pasa();
};
const delServidor = (id: string) => ({ tipo: 'viaje', viajeId: 'v1', llamadaApp: id });

beforeEach(() => {
  vi.useFakeTimers();
  // Cada prueba con su llamada: qué timbra y qué ya calló vive fuera de la pantalla.
  L = `L${(cuenta += 1)}`;
  h.pedir.mockImplementation((_m: string, ruta: string) =>
    Promise.resolve(
      ruta.endsWith('/terminar')
        ? { estado: 'colgada' }
        : { estado: 'llamando', llamada: { id: L, estado: 'llamando', url: 'u', token: 't' } },
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  bandeja.length = 0;
  h.pedidos.length = 0;
  h.estado = 'active';
  h.oyentes.clear();
  h.tarda = 0;
  h.falla = false;
  h.pedir.mockReset();
  h.abrir.mockReset();
});

describe('C-LLAMADA-SUENA · con la app abierta', () => {
  it('timbra por el canal de las llamadas, una sola vez', async () => {
    render(pantalla(L));
    await pasa();
    expect(bandeja).toHaveLength(1);
    expect(h.pedidos[0]).toMatchObject({
      identifier: `llamada-${L}`,
      trigger: { channelId: 'llamada' },
      content: { sound: 'llamada.wav' },
    });
    expect(h.pedidos[0]!.content.title).toBeTruthy();
    // El del servidor llega después: no suena otra vez encima.
    expect(llega('remoto', delServidor(L)).shouldPlaySound).toBe(false);
    expect(bandeja).toHaveLength(1);
  });

  it('si el aviso del servidor ya está sonando, no pone otro, y ese también se calla', async () => {
    expect(llega('remoto', delServidor(L)).shouldPlaySound).toBe(true);
    const v = render(pantalla(L));
    await pasa();
    expect(h.pedidos).toHaveLength(0);
    v.rerender(pantalla(null));
    await pasa();
    expect(bandeja).toHaveLength(0);
  });

  it.each(['contestar', 'rechazar', 'el otro cuelga o vence', 'salir de la pantalla'])(
    'calla al instante: %s',
    async (como) => {
      const v = render(pantalla(L));
      await pasa();
      expect(bandeja).toHaveLength(1);
      if (como === 'contestar') await tocar('llamada-app-contestar');
      else if (como === 'rechazar') await tocar('llamada-app-rechazar');
      else if (como === 'salir de la pantalla') v.unmount();
      else v.rerender(pantalla(null));
      await pasa();
      expect(bandeja).toHaveLength(0);
      // El aviso del servidor que venía atrasado tampoco suena ya.
      expect(llega('remoto', delServidor(L)).shouldPlaySound).toBe(false);
    },
  );

  it('contestó antes de que el timbre alcanzara a salir: no queda sonando en plena llamada', async () => {
    h.tarda = 300;
    render(pantalla(L));
    await pasa();
    await tocar('llamada-app-contestar');
    await pasa(2000);
    expect(bandeja).toHaveLength(0);
  });

  it('el aviso que se coló justo al callar se quita al segundo', async () => {
    const v = render(pantalla(L));
    await pasa();
    v.rerender(pantalla(null));
    await pasa();
    // Ya había pasado el manejador cuando se calló.
    bandeja.push({ request: { identifier: 'tarde', content: { data: delServidor(L) } } });
    await pasa(1100);
    expect(bandeja).toHaveLength(0);
  });

  it('con la app detrás no pone el suyo; al volver, sí, si la llamada sigue', async () => {
    h.estado = 'background';
    render(pantalla(L));
    await pasa();
    expect(h.pedidos).toHaveLength(0);
    h.estado = 'active';
    for (const f of [...h.oyentes]) f('active');
    await pasa();
    expect(bandeja).toHaveLength(1);
  });

  it('sin permiso de avisos no se rompe nada: la llamada se contesta igual', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    h.falla = true;
    render(pantalla(L));
    await pasa();
    expect(screen.queryByTestId('llamada-app-contestar')).not.toBeNull();
    expect(aviso).toHaveBeenCalled();
    aviso.mockRestore();
  });

  it('«Llamada perdida» sí se muestra, aunque esa llamada ya haya callado', async () => {
    const v = render(pantalla(L));
    await pasa();
    v.rerender(pantalla(null));
    await pasa(1100);
    expect(llega(`llamada-${L}`, { tipo: 'viaje', viajeId: 'v1' }).shouldShowList).toBe(true);
  });
});

describe('C-LLAMADA-SUENA · quien llama y cuelga sin respuesta', () => {
  const llamarYColgar = async (telefono: string | null) => {
    render(pantalla(null, telefono));
    if (telefono) {
      await tocar('viaje-llamar-opciones');
      await tocar('llamar-opcion-app');
      await pasa(400);
    } else await tocar('viaje-llamar-app');
    await tocar('llamada-app-colgar');
  };

  it('le ofrece llamar a su número, y se va solo a los 6 segundos', async () => {
    await llamarYColgar('+584121234567');
    expect(screen.queryByTestId('llamada-app-llamar-numero')).not.toBeNull();
    await pasa(5500);
    expect(screen.queryByTestId('llamada-app-llamar-numero')).not.toBeNull();
    await pasa(600);
    expect(screen.queryByTestId('llamada-app-estado')).toBeNull();
  });

  it('donde el servidor no da el número, no se ofrece nada nuevo', async () => {
    await llamarYColgar(null);
    expect(screen.queryByTestId('llamada-app-estado')).not.toBeNull();
    expect(screen.queryByTestId('llamada-app-llamar-numero')).toBeNull();
    expect(screen.queryByTestId('llamada-app-whatsapp')).toBeNull();
  });
});
