// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement, useState } from 'react';
import { ErrorApi } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AvisoDeLlamada } from './AvisoDeLlamada';
import { LlamadaPorApp } from './LlamadaPorApp';
import type { LlamadaAppDelViaje } from './llamadaApp';
import { llamadaDelToque, sePuedeVolverALlamar, textosLlamadaTocada } from './llamadaTocada';

/**
 * C-LLAMADA-WEB (27 dic 2026, visto por Richard) — todos los países, Divoox y Driver: tocar el aviso de
 * una llamada que ya terminó lo dice y deja algo que hacer. Las dos piezas son las reales.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const h = vi.hoisted(() => ({ api: { pedir: vi.fn() }, abajo: 0 }));
const pedir = h.api.pedir;
vi.mock('react-native', () => ({
  View: (p: P) =>
    createElement(
      'div',
      {
        'data-testid': p.testID,
        'data-abajo': (p.style as { paddingBottom?: number } | undefined)?.paddingBottom,
      },
      p.children,
    ),
  Pressable: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, onClick: p.onPress as () => void },
      p.children,
    ),
  ActivityIndicator: () => null,
  BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'web' },
  Linking: { openURL: vi.fn() },
  Vibration: { vibrate: vi.fn(), cancel: vi.fn() },
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: h.abajo, left: 0, right: 0 }),
}));
vi.mock('./diseno', () => ({
  Icono: () => null,
  Text: (p: P) => createElement('span', { 'data-testid': p.testID }, p.children),
}));
vi.mock('./Hoja', () => ({
  Modal: (p: P) =>
    p.visible ? createElement('div', { 'data-testid': p.testID }, p.children) : null,
}));
vi.mock('./sesion', () => ({ useSesion: () => ({ api: h.api }) }));
vi.mock('./ui', () => ({
  C: {},
  Boton: (p: P) =>
    createElement(
      'button',
      { 'data-testid': p.testID, onClick: p.alTocar as () => void },
      String(p.texto),
    ),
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

const V = 'viaje-0001';
const L = 'llamada-0001';
const llamada = (mas: Partial<LlamadaAppDelViaje> = {}): LlamadaAppDelViaje => ({
  disponible: true,
  entrante: null,
  telefonoOtro: null,
  numerosVisibles: false,
  ...mas,
});
type Viaje = { estado: string; llamada: LlamadaAppDelViaje } | null;

/** La pantalla del viaje, armada como en las apps: la llamada de siempre y el aviso encima. */
function Pantalla({
  leer,
  inicial = null,
  idioma = 'es',
}: {
  leer: () => Promise<Viaje>;
  inicial?: Viaje;
  idioma?: string;
}) {
  const [viaje, setViaje] = useState<Viaje>(inicial);
  const [vez, setVez] = useState(1);
  const [abierto, setAbierto] = useState(true);
  const [pedirLlamada, setPedir] = useState(0);
  return createElement(
    'div',
    null,
    viaje
      ? createElement(LlamadaPorApp, {
          viajeId: V,
          llamada: viaje.llamada,
          soy: 'conductor',
          idioma,
          pedirLlamada,
        })
      : null,
    createElement(
      'button',
      {
        'data-testid': 'tocar-otra-vez',
        onClick: () => {
          setVez((n) => n + 1);
          setAbierto(true);
        },
      },
      'otra',
    ),
    createElement(AvisoDeLlamada, {
      toque: abierto ? { viajeId: V, llamadaId: L, vez } : null,
      idioma,
      puedeLlamar: sePuedeVolverALlamar(viaje),
      refrescar: async () => {
        try {
          setViaje(await leer());
          return true;
        } catch {
          return false;
        }
      },
      alLlamar: () => setPedir((n) => n + 1),
      alCerrar: () => setAbierto(false),
    }),
  );
}
const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const abrir = async (p: Parameters<typeof Pantalla>[0]) => {
  render(createElement(Pantalla, p));
  await pausa();
};
const tocar = async (id: string) => {
  fireEvent.click(screen.getByTestId(id));
  await pausa();
};
const titulo = () => screen.queryByTestId('llamada-tocada-titulo')?.textContent ?? null;
const servidor = (estado: string | Error) =>
  pedir.mockImplementation((metodo: string, ruta: string) => {
    if (metodo === 'GET' && ruta === `/datos/viajes/${V}/llamada-app/${L}`)
      return estado instanceof Error ? Promise.reject(estado) : Promise.resolve({ estado });
    return Promise.resolve({
      llamada: { id: 'llamada-0002', estado: 'llamando', url: 'u', token: 't', sala: 's' },
    });
  });
const salientes = () =>
  pedir.mock.calls.filter((c) => c[0] === 'POST' && c[1] === `/datos/viajes/${V}/llamada-app`);

afterEach(() => {
  cleanup();
  pedir.mockReset();
  h.abajo = 0;
});

describe('C-LLAMADA-WEB · tocar el aviso de una llamada', () => {
  it.each(['terminada', 'colgada', 'rechazada', 'sin_respuesta'])(
    'llamada %s con el viaje vivo: lo dice y «Volver a llamar» llama de verdad',
    async (estado) => {
      servidor(estado);
      await abrir({ leer: async () => ({ estado: 'asignado', llamada: llamada() }) });
      expect(titulo()).toBe('Esta llamada ya terminó');
      expect(screen.getByTestId('llamada-tocada-volver').textContent).toBe('Volver a llamar');
      await tocar('llamada-tocada-volver');
      expect(salientes()).toHaveLength(1);
      expect(titulo()).toBeNull();
    },
  );

  it('con varias formas de llamar, «Volver a llamar» abre la misma lista del botón «Llamar»', async () => {
    servidor('colgada');
    const conNumero = llamada({ telefonoOtro: '+10000000000' });
    await abrir({ leer: async () => ({ estado: 'en_curso', llamada: conNumero }) });
    await tocar('llamada-tocada-volver');
    expect(screen.queryByTestId('llamar-opciones')).not.toBeNull();
    expect(salientes()).toHaveLength(0);
  });

  it.each([
    ['cerrado', null],
    ['terminado', { estado: 'terminado', llamada: llamada() }],
    ['vivo, sin forma de llamar', { estado: 'asignado', llamada: llamada({ disponible: false }) }],
  ] as [string, Viaje][])(
    'llamada terminada con el viaje %s: «Entendido», sin ofrecer llamar',
    async (_n, viaje) => {
      servidor('terminada');
      await abrir({ leer: async () => viaje });
      expect(titulo()).toBe('Esta llamada ya terminó');
      expect(screen.queryByTestId('llamada-tocada-volver')).toBeNull();
      expect(screen.getByTestId('llamada-tocada-cerrar').textContent).toBe('Entendido');
      await tocar('llamada-tocada-cerrar');
      expect(titulo()).toBeNull();
    },
  );

  it('con la barra de tres botones de Android (48), el botón queda por encima de ella', async () => {
    h.abajo = 48;
    servidor('terminada');
    await abrir({ leer: async () => null });
    expect(screen.getByTestId('llamada-tocada-panel').dataset.abajo).toBe('80');
  });

  it('404 (el viaje ya no es suyo): la llamada terminó', async () => {
    servidor(new ErrorApi('Ese viaje no existe.', 404));
    await abrir({ leer: async () => null });
    expect(titulo()).toBe('Esta llamada ya terminó');
    expect(screen.getByTestId('llamada-tocada-cerrar').textContent).toBe('Entendido');
  });

  it('sin señal lo dice, y «Reintentar» vuelve a mirar', async () => {
    servidor(new ErrorApi('sin red', 0));
    let hay = false;
    await abrir({
      leer: async () => {
        if (!hay) throw new Error('sin red');
        return { estado: 'asignado', llamada: llamada() };
      },
    });
    expect(titulo()).toBe('No hay señal');
    hay = true;
    servidor('sin_respuesta');
    await tocar('llamada-tocada-reintentar');
    expect(titulo()).toBe('Esta llamada ya terminó');
    expect(screen.queryByTestId('llamada-tocada-volver')).not.toBeNull();
  });

  it('un fallo del servidor, o el viaje que no se pudo leer, no se disfraza de otra cosa', async () => {
    servidor(new ErrorApi('ups', 500));
    await abrir({ leer: async () => null });
    expect(titulo()).toBe('No pudimos abrir la llamada');
    cleanup();
    servidor('terminada');
    await abrir({ leer: () => Promise.reject(new Error('ups')) });
    expect(titulo()).toBe('No pudimos abrir la llamada');
    expect(screen.queryByTestId('llamada-tocada-reintentar')).not.toBeNull();
  });

  it('si sigue sonando, contesta la pantalla de siempre y no sale ningún aviso', async () => {
    servidor('llamando');
    const suena = llamada({ entrante: { id: L, de: 'cliente' } });
    await abrir({ leer: async () => ({ estado: 'asignado', llamada: suena }) });
    expect(titulo()).toBeNull();
    expect(screen.queryByTestId('llamada-tocada-mirando')).toBeNull();
    await tocar('llamada-app-contestar');
    expect(pedir.mock.calls.map((c) => c[1])).toContain(
      `/datos/viajes/${V}/llamada-app/${L}/contestar`,
    );
  });

  it('mientras mira lo dice; tocar otra vez el mismo aviso vuelve a mirar', async () => {
    pedir.mockReturnValue(new Promise(() => undefined));
    await abrir({ leer: async () => null });
    expect(screen.queryByTestId('llamada-tocada-mirando')).not.toBeNull();
    servidor('terminada');
    await tocar('tocar-otra-vez');
    expect(titulo()).toBe('Esta llamada ya terminó');
  });

  it('en inglés', async () => {
    servidor('colgada');
    await abrir({
      idioma: 'en',
      leer: async () => ({ estado: 'asignado', llamada: llamada() }),
    });
    expect(titulo()).toBe('This call has ended');
    expect(screen.getByTestId('llamada-tocada-volver').textContent).toBe('Call back');
    expect(Object.keys(textosLlamadaTocada('en'))).toEqual(Object.keys(textosLlamadaTocada('es')));
  });

  it('solo los avisos de viaje con llamada', () => {
    expect(llamadaDelToque({ tipo: 'viaje', viajeId: V, llamadaApp: L })).toEqual({
      viajeId: V,
      llamadaId: L,
    });
    for (const d of [
      { tipo: 'viaje', viajeId: V },
      { tipo: 'viaje', viajeId: V, llamadaApp: '../x' },
      { tipo: 'camiones_acuerdo', viajeId: V, llamadaApp: L },
    ])
      expect(llamadaDelToque(d)).toBeNull();
  });
});

describe('C-LLAMADA-WEB · Driver atiende el toque', () => {
  const leer = (r: string) => readFileSync(join(__dirname, '../../..', r), 'utf8');
  it('abre el viaje, mira la llamada y «Volver a llamar» usa el botón «Llamar» del viaje', () => {
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    const toque = inicio.slice(
      inicio.indexOf('const alTocarAviso = useCallback('),
      inicio.indexOf('useToqueAviso(alTocarAviso);'),
    );
    expect(toque).toMatch(
      /llamadaDelToque\(d\);\s*if \(llamada\) \{\s*setVista\('inicio'\);\s*setLlamadaTocada\(/,
    );
    expect(inicio).toContain('toque={llamadaTocada}');
    expect(inicio).toContain('refrescar={() => cargar()}');
    expect(inicio).toContain('volverALlamar={volverALlamar}');
    expect(leer('apps/repartidor/src/viajes/ViajeActivo.tsx')).toContain(
      'pedirLlamada={pedirLlamada + volverALlamar}',
    );
  });
});
