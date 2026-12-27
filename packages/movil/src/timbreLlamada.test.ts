// @vitest-environment jsdom
import { globSync, readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { Vibration } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi } from '@tumbite/compartido';
import { LlamadaPorApp } from './LlamadaPorApp';
import { comoMostrarEnPrimerPlano } from './avisosPrimerPlanoRegla';
import { alTocarAvisoDeLlamada } from './timbreLlamada';

/**
 * C-LLAMADA-SUENA (27 dic 2026: cerca de la mitad de las llamadas las colgó quien llamaba sin respuesta) — todos los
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

describe('C-LLAMADA-SUENA · la app se abre desde el aviso de la llamada', () => {
  /** El aviso del servidor sonó con la app detrás o cerrada; al tocarlo, el teléfono lo quita. */
  const tocarElAviso = () => {
    bandeja.length = 0;
    alTocarAvisoDeLlamada(delServidor(L));
  };
  const alFrente = async () => {
    h.estado = 'active';
    for (const f of [...h.oyentes]) f('active');
    await pasa();
  };
  const seContesta = () => screen.queryByTestId('llamada-app-contestar') !== null;

  it('estaba cerrada: el viaje se abre después del toque y no suena un segundo timbre', async () => {
    tocarElAviso();
    render(pantalla(L));
    await pasa(1500);
    expect(h.pedidos).toHaveLength(0);
    expect(seContesta()).toBe(true);
    expect(Vibration.vibrate).toHaveBeenCalled();
  });

  it('estaba detrás, con el viaje abierto: el toque avisa antes de volver al frente', async () => {
    h.estado = 'background';
    render(pantalla(L));
    await pasa();
    tocarElAviso();
    await alFrente();
    expect(h.pedidos).toHaveLength(0);
    expect(seContesta()).toBe(true);
  });

  it.each([
    ['ya sonaba', 0],
    ['venía en camino', 200],
  ])('volvió al frente y el toque avisó después: el timbre que %s se calla', async (_n, tarda) => {
    h.estado = 'background';
    render(pantalla(L));
    h.tarda = tarda;
    await alFrente();
    expect(bandeja).toHaveLength(tarda ? 0 : 1);
    alTocarAvisoDeLlamada(delServidor(L));
    await pasa(1500);
    expect(bandeja).toHaveLength(0);
    expect(seContesta()).toBe(true);
  });

  it('después de contestar no vuelve a sonar, ni al ir y volver ni al abrirse otra vez', async () => {
    tocarElAviso();
    const v = render(pantalla(L));
    await pasa();
    await tocar('llamada-app-contestar');
    h.estado = 'background';
    await alFrente();
    v.unmount();
    // El viaje todavía trae la llamada como si sonara.
    render(pantalla(L));
    await pasa(1500);
    expect(h.pedidos).toHaveLength(0);
  });

  it('contestó sin tocar el aviso: la pantalla que se abre de nuevo tampoco la hace sonar', async () => {
    const v = render(pantalla(L));
    await pasa();
    await tocar('llamada-app-contestar');
    v.unmount();
    h.pedidos.length = 0;
    render(pantalla(L));
    await pasa(1500);
    expect(h.pedidos).toHaveLength(0);
    expect(bandeja).toHaveLength(0);
  });

  it('salió del viaje sin contestar y volvió: esa sí sigue sonando', async () => {
    const v = render(pantalla(L));
    await pasa();
    v.unmount();
    await pasa();
    render(pantalla(L));
    await pasa();
    expect(bandeja).toHaveLength(1);
  });

  it('tocó el aviso y el otro cuelga y vuelve a llamar: la nueva sí suena', async () => {
    tocarElAviso();
    const v = render(pantalla(L));
    await pasa();
    v.rerender(pantalla(null));
    await pasa();
    v.rerender(pantalla(`${L}-otra`));
    await pasa();
    expect(bandeja).toHaveLength(1);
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
    await llamarYColgar('+10000000000');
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

describe('C-LLAMADA-SUENA · en plena llamada no suena nada, aunque aquí nunca haya timbrado', () => {
  const casos = ['antes', 'después'] as const;

  it.each(casos)(
    'contestó la vieja y la app contesta sola la nueva; su aviso llega %s',
    async (c) => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const nueva = `${L}-nueva`;
      const responder = h.pedir.getMockImplementation()!;
      h.pedir.mockImplementation((m: string, ruta: string) =>
        ruta === `/r/${L}/contestar`
          ? Promise.reject(new ErrorApi('Esa llamada ya terminó.', 409))
          : ruta === `/r/${nueva}/contestar`
            ? Promise.resolve({ llamada: { id: nueva, estado: 'en_curso', url: 'u', token: 't' } })
            : (responder(m, ruta) as Promise<unknown>),
      );
      const v = render(pantalla(L));
      await pasa();
      await tocar('llamada-app-contestar');
      if (c === 'antes') expect(llega('remoto', delServidor(nueva)).shouldPlaySound).toBe(true);
      v.rerender(pantalla(nueva));
      await pasa(300);
      expect(h.pedir).toHaveBeenCalledWith('POST', `/r/${nueva}/contestar`, {});
      if (c === 'después') expect(llega('remoto', delServidor(nueva)).shouldPlaySound).toBe(false);
      expect(bandeja).toHaveLength(0);
      vi.mocked(console.warn).mockRestore();
    },
  );

  it.each(casos)('tocó «Llamar» y el otro ya lo llamaba; su aviso llega %s', async (c) => {
    h.pedir.mockResolvedValue({ llamada: { id: L, estado: 'en_curso', url: 'u', token: 't' } });
    render(pantalla(null));
    if (c === 'antes') expect(llega('remoto', delServidor(L)).shouldPlaySound).toBe(true);
    await tocar('viaje-llamar-app');
    await pasa();
    expect(screen.queryByTestId('llamada-app-colgar')).not.toBeNull();
    if (c === 'después') expect(llega('remoto', delServidor(L)).shouldPlaySound).toBe(false);
    expect(bandeja).toHaveLength(0);
  });
});

describe('C-LLAMADA-SUENA · barrido', () => {
  it('toda pantalla que atiende avisos tocados avisa al timbre', () => {
    const conToque = globSync('apps/*/src/**/*.{ts,tsx}').filter(
      (f) => !f.includes('.test.') && /useToqueAviso\(/.test(readFileSync(f, 'utf8')),
    );
    expect(conToque.length).toBeGreaterThanOrEqual(3);
    for (const f of conToque)
      expect(readFileSync(f, 'utf8'), f).toMatch(/alTocarAvisoDeLlamada\((datos|d)\)/);
  });
});
