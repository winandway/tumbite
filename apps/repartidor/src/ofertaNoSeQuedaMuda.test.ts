import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-NO-SE-QUEDA-MUDA (28 dic 2026, medido en el emulador) — todos los países · Driver Android.
 * El audio de mentira hace lo mismo que expo-audio 57 en Android (AudioModule.kt): al pasar la app atrás
 * pausa lo que suena y lo marca; al volver al frente, lo marcado suena solo. `remove` lo saca de esa lista
 * pero no lo apaga: eso lo hace `release`.
 */
const m = vi.hoisted(() => {
  type Repro = { suena: boolean; marcado: boolean; suelto: boolean };
  const lista = new Set<Repro>();
  const todos: Repro[] = [];
  return {
    lista,
    todos,
    estado: 'active' as string,
    oyentes: new Set<(e: string) => void>(),
    puestos: [] as string[],
    mostrar: vi.fn<(...a: unknown[]) => boolean>(),
    burbuja: vi.fn<() => void>(),
    fallaPausa: false,
    esperarAudio: null as Promise<void> | null,
  };
});
vi.mock('react', () => ({
  useEffect: (fn: () => () => void) => {
    desmontarUltima = fn();
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
    addEventListener: (_: string, fn: (e: string) => void) => {
      m.oyentes.add(fn);
      return { remove: () => m.oyentes.delete(fn) };
    },
  },
  Platform: { OS: 'android' },
  Vibration: { vibrate: () => undefined, cancel: () => undefined },
}));
vi.mock('./grandes/accesibilidad', () => ({ vibracionOferta: () => [0, 1] }));
vi.mock('../assets/sonidos/oferta_bucle.wav', () => ({ default: 1 }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    const r = { suena: false, marcado: false, suelto: false };
    m.lista.add(r);
    m.todos.push(r);
    const vivo = () => {
      if (r.suelto) throw new Error('reproductor ya soltado');
    };
    let avisar: (s: { playing: boolean }) => void = () => undefined;
    return {
      play: () => {
        vivo();
        r.suena = true;
        avisar({ playing: true });
      },
      pause: () => {
        vivo();
        if (m.fallaPausa) throw new Error('no pausó');
        r.suena = false;
      },
      seekTo: async () => {
        vivo();
        await m.esperarAudio;
      },
      addListener: (_: string, fn: (s: { playing: boolean }) => void) => {
        avisar = fn;
      },
      remove: () => void m.lista.delete(r),
      release: () => {
        r.suelto = true;
        r.suena = false;
      },
    };
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    quitar: (id: string | null) => {
      m.puestos = id === null ? [] : m.puestos.filter((x) => x !== id);
    },
    mostrar: m.mostrar,
    volumenes: () => ({ multimedia: 0.6, avisos: 0.7 }),
    avisoPuesto: (id: string) => m.puestos.includes(id),
  },
}));
vi.mock('./motorNativo', () => ({ ofertaEnBurbuja: m.burbuja }));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

let desmontarUltima: () => void = () => undefined;
import { alarmaOferta, avisoCorto, useAlarmaOferta as alarmaDeLaHoja } from './sonidoOferta';

const respirar = () => new Promise((listo) => setTimeout(listo, 60));
const suenan = () => m.todos.filter((r) => r.suena).length;
function montar(id: string, segundos = 30) {
  const responder = alarmaDeLaHoja(id, Date.now() + segundos * 1000, 'es');
  return { responder, desmontar: desmontarUltima };
}
/** Bloquear la pantalla o ir al inicio: primero lo nativo de expo-audio, después el aviso a la app. */
async function irAtras() {
  for (const r of m.lista)
    if (r.suena) {
      r.marcado = true;
      r.suena = false;
    }
  m.estado = 'background';
  for (const fn of [...m.oyentes]) fn('background');
  await respirar();
}
async function volver() {
  for (const r of m.lista)
    if (r.marcado) {
      r.marcado = false;
      r.suena = true;
    }
  m.estado = 'active';
  for (const fn of [...m.oyentes]) fn('active');
  await respirar();
}

beforeEach(async () => {
  desmontarUltima();
  desmontarUltima = () => undefined;
  m.fallaPausa = false;
  m.esperarAudio = null;
  await volver();
  alarmaOferta.parar('sesion');
  await respirar();
  // Lo que quede sin soltar sigue ahí para la prueba siguiente, como en el teléfono; solo se apaga.
  for (const r of m.todos) r.suena = r.marcado = false;
  m.puestos = [];
  m.burbuja.mockReset();
  m.mostrar.mockReset().mockImplementation((id) => {
    m.puestos = [String(id)];
    return true;
  });
});

describe('C-OFERTA-NO-SE-QUEDA-MUDA: la app pasa atrás con la oferta viva', () => {
  it('C-BURBUJA-DRIVER · avisa a la burbuja solo cuando el aviso de la oferta quedó puesto', async () => {
    montar('of-b', 30);
    await respirar();
    expect(m.burbuja).not.toHaveBeenCalled();
    await irAtras();
    expect(m.puestos).toEqual(['of-b']);
    expect(m.burbuja).toHaveBeenCalledTimes(1);
    await volver();
    m.burbuja.mockReset();
    m.puestos = [];
    m.mostrar.mockReturnValue(false);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await irAtras();
    expect(m.burbuja).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('suena su aviso por el canal de siempre, con lo que le queda; nunca los dos', async () => {
    montar('of-1', 30);
    await respirar();
    await vi.waitFor(() => expect(suenan()).toBe(1));
    await irAtras();
    expect(m.puestos).toEqual(['of-1']);
    expect(suenan()).toBe(0);
    const [id, , , segundos, canal] = m.mostrar.mock.calls[0] ?? [];
    expect([id, canal]).toEqual(['of-1', 'ofertas']);
    expect(segundos).toBeGreaterThan(27);
    expect(segundos).toBeLessThanOrEqual(30);
  });

  it('al volver con la oferta viva sigue el tono propio y el aviso se quita', async () => {
    montar('of-1');
    await respirar();
    await irAtras();
    await volver();
    await vi.waitFor(() => expect(suenan()).toBe(1));
    expect(m.puestos).toEqual([]);
  });

  it('si llegó con la app ya detrás, también suena su aviso; el que ya estaba no se repite', async () => {
    await irAtras();
    montar('of-1');
    await respirar();
    expect(m.mostrar).toHaveBeenCalledTimes(1);
    desmontarUltima();
    await respirar();
    m.puestos = ['of-2'];
    montar('of-2');
    await respirar();
    expect(m.mostrar).toHaveBeenCalledTimes(1);
  });

  it('si se retira con la app detrás, su aviso se quita', async () => {
    const { desmontar } = montar('of-1');
    await respirar();
    await irAtras();
    desmontar();
    await respirar();
    expect(m.puestos).toEqual([]);
  });

  it('ya respondida o vencida, irse atrás no pone aviso y volver no la hace sonar', async () => {
    const { responder } = montar('of-1');
    await respirar();
    responder('aceptada');
    await irAtras();
    await volver();
    expect(m.mostrar).not.toHaveBeenCalled();
    expect(suenan()).toBe(0);
    montar('of-2', 0.05);
    await new Promise((listo) => setTimeout(listo, 80));
    await irAtras();
    expect(m.mostrar).not.toHaveBeenCalled();
  });

  it('si vuelve antes de que salga el aviso, no se pone', async () => {
    montar('of-1');
    await respirar();
    const atras = irAtras();
    await volver();
    await atras;
    expect(m.mostrar).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(suenan()).toBe(1));
  });

  it('si el aviso no se pudo poner, queda anotado', async () => {
    const anotado = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    m.mostrar.mockReturnValue(false);
    montar('of-1');
    await respirar();
    await irAtras();
    expect(anotado).toHaveBeenCalledWith(expect.stringContaining('quedó sin sonido'));
    m.mostrar.mockImplementation(() => {
      throw new Error('sin permiso');
    });
    await volver();
    await irAtras();
    expect(anotado.mock.calls.map((c) => String(c[0]))).toEqual([
      expect.stringContaining('quedó sin sonido'),
      expect.stringContaining('no se pudo poner el aviso'),
    ]);
    anotado.mockRestore();
  });

  it('el aviso nativo se apaga solo con los segundos que le quedan, también con uno o dos', () => {
    const kotlin = readFileSync(
      join(
        __dirname,
        '../../../packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
      ),
      'utf8',
    );
    expect(kotlin).toContain('.setTimeoutAfter(segundos.coerceIn(1, 600) * 1000L)');
  });
});

describe('C-OFERTA-NO-SE-QUEDA-MUDA: el tono no vuelve sin oferta', () => {
  it('venció con la app detrás: al volver no suena nada', async () => {
    const { desmontar } = montar('of-1', 0.2);
    await respirar();
    await vi.waitFor(() => expect(suenan()).toBe(1));
    await irAtras();
    await new Promise((listo) => setTimeout(listo, 220));
    await volver();
    expect(suenan()).toBe(0);
    desmontar();
    await irAtras();
    await volver();
    expect(suenan()).toBe(0);
  });

  it('al responder o vencer el reproductor queda suelto, no en pausa', async () => {
    const { responder } = montar('of-1');
    await respirar();
    responder('rechazada');
    expect(m.lista.size).toBe(0);
    expect(m.todos.at(-1)?.suelto).toBe(true);
  });

  it('si un paso de apagarlo falla, los demás se hacen y queda anotado', async () => {
    const anotado = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { responder } = montar('of-1');
    await respirar();
    m.fallaPausa = true;
    responder('aceptada');
    expect(suenan()).toBe(0);
    expect(m.lista.size).toBe(0);
    expect(anotado).toHaveBeenCalled();
    anotado.mockRestore();
  });

  it('respondida mientras el sonido todavía cargaba: no arranca después', async () => {
    let cargo: () => void = () => undefined;
    m.esperarAudio = new Promise((listo) => {
      cargo = listo;
    });
    const { responder } = montar('of-1');
    await respirar();
    responder('aceptada');
    cargo();
    await respirar();
    expect(suenan()).toBe(0);
    expect(m.lista.size).toBe(0);
    montar('of-2').responder('aceptada');
    await respirar();
    expect(m.lista.size).toBe(0);
  });

  it('el aviso corto de «no has iniciado el viaje» tampoco vuelve al regresar', async () => {
    avisoCorto();
    await respirar();
    await vi.waitFor(() => expect(suenan()).toBe(1));
    await irAtras();
    await volver();
    expect(suenan()).toBe(0);
  });
});
