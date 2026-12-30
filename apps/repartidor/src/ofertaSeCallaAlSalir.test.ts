import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-SUENA-EN-BUCLE (28 dic 2026, hallazgo del revisor) — todos los países · Driver. Al cerrarse
 * la hoja de la oferta (se quita de la pantalla sin pasar por Aceptar ni Rechazar), la alarma se calla.
 * Sin esa línea todo lo demás seguía en verde y la oferta se quedaba sonando hasta su tope.
 */
const m = vi.hoisted(() => ({
  estado: 'active' as string,
  efectos: [] as (() => void | (() => void))[],
  oyentes: [] as ((e: string) => void)[],
  quitados: 0,
  play: vi.fn(),
  pause: vi.fn(),
}));
vi.mock('react', () => ({
  useEffect: (fn: () => void | (() => void)) => {
    m.efectos.push(fn);
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
    addEventListener: (_: string, fn: (e: string) => void) => {
      m.oyentes.push(fn);
      return {
        remove: () => {
          m.quitados += 1;
        },
      };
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
    remove: () => undefined,
    release: () => undefined,
    seekTo: () => Promise.resolve(),
    addListener: () => undefined,
  }),
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    quitar: () => undefined,
    mostrar: () => true,
    volumenes: () => null,
    avisoPuesto: () => false,
  },
}));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

// Con otro nombre: aquí no hay componente; `useEffect` es de mentira y solo guarda el efecto.
import { alarmaOferta, useAlarmaOferta as alarmaDeLaHoja } from './sonidoOferta';

/** Monta la hoja de la oferta `id` y devuelve cómo se desmonta. */
function montar(id: string) {
  m.efectos = [];
  alarmaDeLaHoja(id, Date.now() + 30_000, 'es');
  expect(m.efectos).toHaveLength(1);
  const desmontar = m.efectos[0]?.();
  expect(typeof desmontar).toBe('function');
  return desmontar as () => void;
}

describe('la oferta se calla al cerrarse su hoja', () => {
  beforeEach(() => {
    alarmaOferta.parar('sesion');
    m.estado = 'active';
    m.oyentes = [];
    m.quitados = 0;
  });

  it('suena al montarse y deja de sonar al desmontarse, sin tocar Aceptar ni Rechazar', () => {
    const desmontar = montar('of-1');
    expect(alarmaOferta.sonando()).toBe('of-1');
    desmontar();
    expect(alarmaOferta.sonando()).toBeNull();
    // Y deja de escuchar si la app va y vuelve: una hoja cerrada no vuelve a sonar.
    expect(m.quitados).toBe(1);
  });

  it('la hoja vieja que se cierra tarde no calla la oferta nueva', () => {
    const desmontarVieja = montar('of-1');
    montar('of-2');
    desmontarVieja();
    expect(alarmaOferta.sonando()).toBe('of-2');
  });
});
