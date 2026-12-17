import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CODIGO_BASE_OCUPADA, ErrorApi } from './api';
import {
  type AlcanceCarga,
  type RespuestaPreguntaCorta,
  REVISAR_INTERRUPTOR_MS,
  SIN_PREGUNTA_MS,
  TODO_CADA_MS,
  crearPreguntaCorta,
} from './preguntaCorta';
import { _azarSondeo, crearSondeo } from './sondeo';

/**
 * C-PREGUNTA-CORTA (F0-7 y F0-8, 16 dic 2026): la vuelta del sondeo de las apps con la pregunta corta, con
 * relojes de mentira. Cada 5 s va solo la pregunta; lo crítico cada minuto o cuando hay algo nuevo;
 * todo lo demás cada cinco minutos. Apagada, desconocida o fallando, la vuelta es la de siempre.
 */
beforeEach(() => {
  vi.useFakeTimers();
  _azarSondeo(() => 1);
});
afterEach(() => vi.useRealTimers());

const CADA_MS = 5_000;

/** Un servidor de mentira: lo que contesta la pregunta y lo que cuenta cada carga. */
function servidor() {
  const s = {
    activa: true,
    sello: 's1',
    cadaMs: CADA_MS,
    fallo: null as ErrorApi | null,
    cargaFalla: false,
    preguntas: 0,
    cargas: { todo: 0, critico: 0 } as Record<AlcanceCarga, number>,
  };
  const preguntar = async (): Promise<RespuestaPreguntaCorta> => {
    s.preguntas++;
    if (s.fallo) throw s.fallo;
    return s.activa
      ? { activa: true, sello: s.sello, cadaMs: s.cadaMs, completoCadaMs: 60_000 }
      : { activa: false, sello: null, cadaMs: CADA_MS, completoCadaMs: 60_000 };
  };
  const cargar = async (alcance: AlcanceCarga) => {
    s.cargas[alcance]++;
    return !s.cargaFalla;
  };
  return { s, preguntar, cargar };
}

/** La vuelta con la pregunta corta, en el motor de siempre, cada 5 s. */
function arrancar(op: ReturnType<typeof servidor>) {
  const p = crearPreguntaCorta({ preguntar: op.preguntar, cargar: op.cargar });
  const sondeo = crearSondeo({ fn: p.vuelta, cadaMs: CADA_MS, topeMs: 20_000 });
  return { p, sondeo };
}

describe('C-PREGUNTA-CORTA · encendida: cada 5 s solo la pregunta', () => {
  it('sin nada nuevo en diez minutos: 121 preguntas, todo tres veces y lo crítico cada minuto', async () => {
    const op = servidor();
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    sondeo.detener();
    expect(op.s.preguntas).toBe(121);
    // Al abrir, a los cinco minutos y a los diez.
    expect(op.s.cargas.todo).toBe(3);
    // Cada minuto que no tocó todo.
    expect(op.s.cargas.critico).toBe(8);
  });

  it('un sello nuevo carga todo en esa misma vuelta, y una sola vez', async () => {
    const op = servidor();
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    expect(op.s.cargas.todo).toBe(1);
    await vi.advanceTimersByTimeAsync(12_000);
    op.s.sello = 's2';
    await vi.advanceTimersByTimeAsync(3_000);
    expect(op.s.cargas.todo).toBe(2);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(op.s.cargas.todo).toBe(2);
    sondeo.detener();
  });

  it('si la carga falla, el sello no se guarda: la vuelta siguiente vuelve a cargar todo', async () => {
    const op = servidor();
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    op.s.sello = 's2';
    op.s.cargaFalla = true;
    await vi.advanceTimersByTimeAsync(CADA_MS);
    expect(op.s.cargas.todo).toBe(2);
    expect(sondeo.fallos()).toBe(1);
    op.s.cargaFalla = false;
    // El sondeo espera el doble tras el fallo.
    await vi.advanceTimersByTimeAsync(2 * CADA_MS);
    expect(op.s.cargas.todo).toBe(3);
    expect(sondeo.fallos()).toBe(0);
    await vi.advanceTimersByTimeAsync(CADA_MS);
    expect(op.s.cargas.todo).toBe(3);
    sondeo.detener();
  });

  it('una carga hecha por otro lado (una acción) cuenta como la última', async () => {
    const op = servidor();
    const { p, sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(30_000);
    p.cargado('todo');
    await vi.advanceTimersByTimeAsync(31_000);
    expect(op.s.cargas.critico).toBe(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(op.s.cargas.critico).toBe(1);
    sondeo.detener();
  });

  it('las funciones pueden llegar en cada vuelta (una pantalla de React) y la pieza sigue igual', async () => {
    const op = servidor();
    // Sin funciones al crearla: cada vuelta trae las suyas, nuevas cada vez.
    const p = crearPreguntaCorta();
    await expect(p.vuelta()).rejects.toThrow(/faltan la pregunta y la carga/);
    const sondeo = crearSondeo({
      fn: () => p.vuelta({ preguntar: () => op.preguntar(), cargar: (a) => op.cargar(a) }),
      cadaMs: CADA_MS,
      topeMs: 20_000,
    });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    sondeo.detener();
    // Lo mismo que con las funciones al crearla: el sello y los tiempos viven en la pieza.
    expect(op.s.preguntas).toBe(121);
    expect(op.s.cargas.todo).toBe(3);
    expect(op.s.cargas.critico).toBe(8);
  });

  it('un sondeo de 4 s con el servidor en 5 s pregunta en cada vuelta', async () => {
    const op = servidor();
    const p = crearPreguntaCorta({ preguntar: op.preguntar, cargar: op.cargar });
    const sondeo = crearSondeo({ fn: p.vuelta, cadaMs: 4_000 });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(40_000);
    sondeo.detener();
    expect(op.s.preguntas).toBe(11);
  });

  it('si el servidor pide preguntar cada 10 s, pregunta una vuelta sí y otra no', async () => {
    const op = servidor();
    op.s.cadaMs = 10_000;
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(60_000);
    sondeo.detener();
    expect(op.s.preguntas).toBe(7);
  });
});

describe('C-PREGUNTA-CORTA · apagada, desconocida o fallando: la vuelta de siempre', () => {
  it('apagada en el servidor: carga todo cada 5 s, como antes, y pregunta otra vez cada minuto', async () => {
    const op = servidor();
    op.s.activa = false;
    const { p, sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(55_000);
    expect(op.s.cargas.todo).toBe(12);
    expect(op.s.preguntas).toBe(1);
    expect(p.modo()).toBe('como_antes');
    // Al encenderla, la siguiente pregunta (al minuto) ya va con el sello.
    op.s.activa = true;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(op.s.preguntas).toBe(2);
    expect(p.modo()).toBe('pregunta');
    const todo = op.s.cargas.todo;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(op.s.cargas.todo).toBe(todo);
    sondeo.detener();
  });

  it('un servidor que no la conoce (404): diez minutos con la vuelta de siempre', async () => {
    const op = servidor();
    op.s.fallo = new ErrorApi('No existe.', 404);
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(SIN_PREGUNTA_MS - CADA_MS);
    expect(op.s.preguntas).toBe(1);
    expect(op.s.cargas.todo).toBe(SIN_PREGUNTA_MS / CADA_MS);
    await vi.advanceTimersByTimeAsync(CADA_MS);
    expect(op.s.preguntas).toBe(2);
    sondeo.detener();
  });

  it('un error del servidor (500): carga todo y vuelve a preguntar al minuto', async () => {
    const op = servidor();
    op.s.fallo = new ErrorApi('Algo falló.', 500);
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    expect(op.s.cargas.todo).toBe(1);
    expect(sondeo.fallos()).toBe(0);
    await vi.advanceTimersByTimeAsync(REVISAR_INTERRUPTOR_MS);
    expect(op.s.preguntas).toBe(2);
    sondeo.detener();
  });

  it('sin red, con la sesión cerrada o con la base ocupada: no carga nada y el sondeo espera cada vez más', async () => {
    for (const [estado, datos] of [
      [0, undefined],
      [401, undefined],
      [429, undefined],
      [503, { codigo: CODIGO_BASE_OCUPADA }],
    ] as const) {
      const op = servidor();
      op.s.fallo = new ErrorApi('Sin respuesta.', estado, undefined, datos);
      const { sondeo } = arrancar(op);
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(60_000);
      sondeo.detener();
      expect(op.s.cargas.todo + op.s.cargas.critico, `estado ${estado}`).toBe(0);
      expect(op.s.preguntas, `estado ${estado}`).toBeLessThanOrEqual(5);
    }
  });
});

describe('C-PREGUNTA-CORTA · el tiempo hasta que aparece la oferta, antes y después', () => {
  it('con la pregunta, la oferta aparece en la misma vuelta que antes (como mucho 5 s después)', async () => {
    const medir = async (encendida: boolean) => {
      const llega = 12_300;
      let vistaEn: number | null = null;
      const op = servidor();
      op.s.activa = encendida;
      const inicio = Date.now();
      const preguntar = op.preguntar;
      // El sello cambia cuando llega la oferta; la carga la trae si ya llegó.
      op.preguntar = async () => {
        op.s.sello = Date.now() - inicio >= llega ? 'con-oferta' : 's1';
        return preguntar();
      };
      op.cargar = async (alcance) => {
        op.s.cargas[alcance]++;
        if (vistaEn === null && Date.now() - inicio >= llega) vistaEn = Date.now() - inicio;
        return true;
      };
      const { sondeo } = arrancar(op);
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(30_000);
      sondeo.detener();
      return { espera: (vistaEn ?? Infinity) - llega, llamadas: op.s };
    };
    const antes = await medir(false);
    const despues = await medir(true);
    expect(antes.espera).toBeLessThanOrEqual(CADA_MS);
    expect(despues.espera).toBeLessThanOrEqual(antes.espera);
    // Y con muchas menos cargas enteras: antes, una por vuelta.
    expect(antes.llamadas.cargas.todo).toBe(7);
    expect(despues.llamadas.cargas.todo).toBe(2);
  });

  it('cinco minutos sin cambios cargan todo otra vez (servicios, billetera y Flex)', async () => {
    const op = servidor();
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(TODO_CADA_MS - CADA_MS);
    expect(op.s.cargas.todo).toBe(1);
    await vi.advanceTimersByTimeAsync(CADA_MS);
    expect(op.s.cargas.todo).toBe(2);
    sondeo.detener();
  });
});

describe('C-DRIVER-POCOS-MEGAS · la vuelta de siempre sin repetir lo pesado cada 5 s (17 dic 2026)', () => {
  /** Driver: lo crítico cada vuelta; servicios, billetera y Flex solo cada minuto. */
  function arrancarConPausa(op: ReturnType<typeof servidor>) {
    const p = crearPreguntaCorta({
      preguntar: op.preguntar,
      cargar: op.cargar,
      comoAntesTodoCadaMs: 60_000,
    });
    const sondeo = crearSondeo({ fn: p.vuelta, cadaMs: CADA_MS, topeMs: 20_000 });
    return { p, sondeo };
  }

  it('apagada con pausa: lo crítico en cada vuelta y todo una vez por minuto (antes, todo cada 5 s)', async () => {
    const op = servidor();
    op.s.activa = false;
    const { sondeo } = arrancarConPausa(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(55_000);
    // 12 vueltas: la primera carga todo; las otras once, lo crítico.
    expect(op.s.cargas.todo).toBe(1);
    expect(op.s.cargas.critico).toBe(11);
    sondeo.detener();
  });

  it('a los 60 s la vuelta vuelve a cargar todo', async () => {
    const op = servidor();
    op.s.activa = false;
    const { sondeo } = arrancarConPausa(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(op.s.cargas.todo).toBe(2);
    sondeo.detener();
  });

  it('un servidor que no la conoce (404) también lleva la pausa, y la oferta sigue llegando cada vuelta', async () => {
    const op = servidor();
    op.s.fallo = new ErrorApi('No existe.', 404);
    const { sondeo } = arrancarConPausa(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(55_000);
    expect(op.s.cargas.todo + op.s.cargas.critico).toBe(12);
    expect(op.s.cargas.todo).toBe(1);
    sondeo.detener();
  });

  it('sin la opción, la vuelta de siempre sigue cargando todo cada vuelta (restaurante, panel y cliente)', async () => {
    const op = servidor();
    op.s.activa = false;
    const { sondeo } = arrancar(op);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(55_000);
    expect(op.s.cargas.todo).toBe(12);
    expect(op.s.cargas.critico).toBe(0);
    sondeo.detener();
  });
});
