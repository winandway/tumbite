import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { Pedidos } from './Pedidos';

/**
 * C-PREGUNTA-CORTA (F0-8, 16 dic 2026) — todos los países · panel web del restaurante. Cada 5 s va
 * solo la pregunta corta; los pedidos se cargan cuando el sello cambia y cada minuto (esa carga
 * anota la señal del local). Con la pregunta apagada en el servidor, la vuelta es la de siempre.
 */
const servidor = { activa: true, sello: 's1', completoCadaMs: 60_000 };
const llamadas = new Map<string, number>();
const contar = (ruta: string) => llamadas.set(ruta, (llamadas.get(ruta) ?? 0) + 1);
const cuantas = (ruta: string) => llamadas.get(ruta) ?? 0;

beforeEach(() => {
  vi.useFakeTimers();
  llamadas.clear();
  Object.assign(servidor, { activa: true, sello: 's1', completoCadaMs: 60_000 });
  class AudioFalso {
    loop = false;
    play = vi.fn(() => Promise.resolve());
    pause = vi.fn();
  }
  vi.stubGlobal('Audio', AudioFalso);
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0]!;
    contar(ruta);
    const cuerpo =
      ruta === '/datos/pregunta-corta'
        ? servidor.activa
          ? { activa: true, sello: servidor.sello, cadaMs: 5_000, completoCadaMs: 60_000 }
          : { activa: false, sello: null, cadaMs: 5_000, completoCadaMs: 60_000 }
        : { pedidos: [], prepSugerida: 20, cocinaOcupada: 0, restaurante: {} };
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pasar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('C-PREGUNTA-CORTA · el panel web del restaurante pregunta primero', () => {
  it('sin nada nuevo, un minuto son doce preguntas y los pedidos se cargan al abrir y al minuto', async () => {
    render(<Pedidos idioma="es" />);
    await pasar(0);
    expect(cuantas('/datos/pregunta-corta')).toBe(1);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(1);
    await pasar(55_000);
    expect(cuantas('/datos/pregunta-corta')).toBe(12);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(1);
    await pasar(5_000);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(2);
  });

  it('un pedido nuevo (otro sello) se carga en la siguiente pregunta', async () => {
    render(<Pedidos idioma="es" />);
    await pasar(0);
    await pasar(10_000);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(1);
    servidor.sello = 's2';
    await pasar(5_000);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(2);
  });

  it('apagada en el servidor: los pedidos cada 5 s, como antes', async () => {
    servidor.activa = false;
    render(<Pedidos idioma="es" />);
    await pasar(0);
    await pasar(25_000);
    expect(cuantas('/datos/restaurante/pedidos')).toBe(6);
    expect(cuantas('/datos/pregunta-corta')).toBe(1);
  });
});
