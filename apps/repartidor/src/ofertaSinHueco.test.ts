import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-SOBRE-BLOQUEO (27 dic 2026, la oferta salía muda) — todos los países · Driver. El motor de
 * verdad, con el audio y el teléfono de mentira: el aviso del sistema solo se quita cuando la alarma
 * propia YA suena y la app está a la vista.
 */
const m = vi.hoisted(() => ({
  estado: 'active' as string,
  oyente: null as ((s: { playing: boolean }) => void) | null,
  play: vi.fn(),
  pause: vi.fn(),
  quitar: vi.fn(),
}));
vi.mock('react', () => ({ useEffect: () => undefined }));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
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
    seekTo: () => Promise.resolve(),
    addListener: (_: string, fn: (s: { playing: boolean }) => void) => {
      m.oyente = fn;
    },
  }),
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({ OfertaBloqueo: { quitar: m.quitar } }));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

import { alarmaOferta, callarAvisosDeOfertaVieja } from './sonidoOferta';

const respirar = () => new Promise((listo) => setTimeout(listo, 20));

describe('el aviso de la oferta suena hasta que suena la alarma propia', () => {
  beforeEach(async () => {
    alarmaOferta.parar('sesion');
    m.estado = 'active';
    await respirar();
    vi.clearAllMocks();
  });

  it('no se quita al empezar, sino cuando el tono ya suena; y una sola vez', async () => {
    alarmaOferta.empezar('of-1', Date.now() + 30_000);
    await vi.waitFor(() => expect(m.play).toHaveBeenCalled());
    m.oyente?.({ playing: false });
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
