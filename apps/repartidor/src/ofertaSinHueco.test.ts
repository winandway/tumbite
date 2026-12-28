import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-SOBRE-BLOQUEO (27 dic 2026, la oferta salía muda) — todos los países · Driver. El motor de
 * verdad, con el audio y el teléfono de mentira: el aviso del sistema solo se quita cuando la alarma
 * propia YA suena y la app está a la vista.
 */
const m = vi.hoisted(() => ({
  estado: 'active' as string,
  oyente: null as ((s: { playing: boolean; isBuffering?: boolean }) => void) | null,
  play: vi.fn(),
  pause: vi.fn(),
  quitar: vi.fn(),
  mostrar: vi.fn<(...a: unknown[]) => boolean>(() => true),
  volumenes: null as { multimedia: number; avisos: number } | null,
  puestos: [] as string[],
}));
vi.mock('react', () => ({ useEffect: () => undefined }));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
    addEventListener: () => ({ remove: () => undefined }),
  },
  Platform: { OS: 'android' },
  Vibration: { vibrate: () => undefined, cancel: () => undefined },
}));
vi.mock('./grandes/accesibilidad', () => ({ vibracionOferta: () => [0, 1] }));
vi.mock('../assets/sonidos/oferta_bucle.wav', () => ({ default: 1 }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => ({
    play: m.play,
    pause: m.pause,
    remove: () => undefined,
    release: () => undefined,
    seekTo: () => Promise.resolve(),
    addListener: (_: string, fn: (s: { playing: boolean; isBuffering?: boolean }) => void) => {
      m.oyente = fn;
    },
  }),
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    quitar: m.quitar,
    mostrar: m.mostrar,
    volumenes: () => m.volumenes,
    avisoPuesto: (id: string) => m.puestos.includes(id),
  },
}));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

import { alarmaOferta, callarAvisosDeOfertaVieja } from './sonidoOferta';

const respirar = () => new Promise((listo) => setTimeout(listo, 20));

describe('el aviso de la oferta suena hasta que suena la alarma propia', () => {
  beforeEach(async () => {
    alarmaOferta.parar('sesion');
    m.estado = 'active';
    m.volumenes = null;
    m.puestos = [];
    await respirar();
    vi.clearAllMocks();
  });

  it('no se quita al empezar, sino cuando el tono ya suena; y una sola vez', async () => {
    alarmaOferta.empezar('of-1', Date.now() + 30_000);
    await vi.waitFor(() => expect(m.play).toHaveBeenCalled());
    m.oyente?.({ playing: false });
    m.oyente?.({ playing: true, isBuffering: true });
    await respirar();
    expect(m.quitar).not.toHaveBeenCalled();
    m.oyente?.({ playing: true });
    m.oyente?.({ playing: true });
    await vi.waitFor(() => expect(m.quitar).toHaveBeenCalled());
    await respirar();
    expect(m.quitar).toHaveBeenCalledTimes(1);
  });

  it('con la app detrás no se quita, ni al sonar ni al revisar las viejas', async () => {
    alarmaOferta.empezar('of-2', Date.now() + 30_000);
    await vi.waitFor(() => expect(m.play).toHaveBeenCalled());
    m.estado = 'background';
    m.oyente?.({ playing: true });
    alarmaOferta.parar('fondo');
    callarAvisosDeOfertaVieja();
    await respirar();
    expect(m.quitar).not.toHaveBeenCalled();
  });

  it('se calla al aceptar, y cuando el servidor dice que ya no hay ninguna', async () => {
    alarmaOferta.empezar('of-3', Date.now() + 30_000);
    callarAvisosDeOfertaVieja();
    await respirar();
    expect(m.quitar).not.toHaveBeenCalled();
    alarmaOferta.parar('aceptada');
    await vi.waitFor(() => expect(m.quitar).toHaveBeenCalledTimes(1));
    callarAvisosDeOfertaVieja();
    await vi.waitFor(() => expect(m.quitar).toHaveBeenCalledTimes(2));
  });
});

/** Medido en el emulador el 27 dic 2026: multimedia en 0 y notificaciones en 5, cero segundos de sonido. */
describe('C-OFERTA-CON-VOLUMEN-EN-CERO: la oferta suena por su aviso', () => {
  beforeEach(async () => {
    alarmaOferta.parar('sesion');
    m.estado = 'active';
    m.volumenes = { multimedia: 0, avisos: 0.7 };
    m.puestos = [];
    await respirar();
    vi.clearAllMocks();
  });

  it('el aviso que ya sonaba se queda y la alarma propia no empieza; al aceptar se calla', async () => {
    m.puestos = ['of-4'];
    alarmaOferta.empezar('of-4', Date.now() + 30_000);
    await respirar();
    expect(m.quitar).not.toHaveBeenCalled();
    expect(m.play).not.toHaveBeenCalled();
    expect(m.mostrar).not.toHaveBeenCalled();
    alarmaOferta.parar('aceptada');
    await vi.waitFor(() => expect(m.quitar).toHaveBeenCalledTimes(1));
  });

  it('con la app a la vista no hay aviso: se pone uno, sin las dos cosas a la vez', async () => {
    alarmaOferta.empezar('of-5', Date.now() + 30_000);
    await vi.waitFor(() => expect(m.mostrar).toHaveBeenCalledTimes(1));
    expect(m.mostrar.mock.calls[0]?.[0]).toBe('of-5');
    expect(m.mostrar.mock.calls[0]?.[4]).toBe('ofertas');
    await respirar();
    expect(m.play).not.toHaveBeenCalled();
    for (const motivo of ['rechazada', 'tope', 'retirada'] as const) {
      alarmaOferta.empezar(`of-${motivo}`, Date.now() + 30_000);
      await respirar();
      m.quitar.mockClear();
      alarmaOferta.parar(motivo);
      await vi.waitFor(() => expect(m.quitar, motivo).toHaveBeenCalledTimes(1));
    }
  });

  it('si la contestó antes de poner el aviso, no se pone', async () => {
    alarmaOferta.empezar('of-6', Date.now() + 30_000);
    alarmaOferta.parar('rechazada');
    await respirar();
    expect(m.mostrar).not.toHaveBeenCalled();
    expect(m.play).not.toHaveBeenCalled();
  });

  it('con volumen que se oye, sin poder poner el aviso o con todo en silencio: la alarma de siempre', async () => {
    const casos = [
      { v: { multimedia: 0.6, avisos: 0.7 }, puede: true },
      { v: { multimedia: 0, avisos: 0.7 }, puede: false },
      { v: { multimedia: 0.1, avisos: 0 }, puede: true },
    ];
    for (const [i, x] of casos.entries()) {
      m.volumenes = x.v;
      m.mostrar.mockReturnValueOnce(x.puede);
      m.play.mockClear();
      alarmaOferta.empezar(`caso-${i}`, Date.now() + 30_000);
      await vi.waitFor(() => expect(m.play, `caso ${i}`).toHaveBeenCalledTimes(1));
      m.mostrar.mockReset().mockReturnValue(true);
    }
  });
});
