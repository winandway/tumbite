// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSugerenciasDireccion } from './lugares';

/**
 * C-BUSCADOR-MENOS-CONSULTAS (1 ene 2027, Gerencia) — todos los países. Google cobra cada consulta del
 * buscador de direcciones. Aquí se escribe como una persona (letra por letra, con su ritmo y sus
 * errores) sobre la pieza real y se cuentan las consultas.
 */
const TEXTOS = [
  'Terminal de pasajeros',
  'Plaza Bolívar',
  'Hospital',
  'Sambil Valencia',
  'Centro comercial Metrópolis',
  'Avenida Bolívar norte',
  'Urbanización La Viña',
  'Aeropuerto',
  'Universidad de Carabobo',
  'San Diego',
  'Twelve Oaks Mall',
  'Novi Public Library',
  '43381 Grand River Ave',
  'Walmart',
];
function azar(semilla: number) {
  let s = semilla;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Las teclas de una persona: qué queda escrito y cuánto tardó en tocar la siguiente. */
function teclas(texto: string, ppm: number, cv: number, r: () => number) {
  const media = 60_000 / (5 * ppm);
  const s2 = Math.log(1 + cv * cv);
  const pausa = () => {
    const z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    return Math.exp(Math.log(media) - s2 / 2 + Math.sqrt(s2) * z);
  };
  const t: { texto: string; ms: number }[] = [];
  for (let i = 1; i <= texto.length; i++) {
    if (i > 1 && r() < 0.05) {
      t.push({ texto: texto.slice(0, i - 1) + 'x', ms: pausa() });
      t.push({ texto: texto.slice(0, i - 1), ms: pausa() });
    }
    t.push({ texto: texto.slice(0, i), ms: pausa() });
  }
  return t;
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const LISTA = (id: string) => ({ sugerencias: [{ id, texto: id }] });
const pasar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('C-BUSCADOR-MENOS-CONSULTAS: menos preguntas a Google por cada dirección', () => {
  it('al ritmo medio de un celular (36 palabras por minuto), menos de cuatro consultas por dirección; con 300 de espera eran más de siete', async () => {
    const r = azar(7);
    let consultas = 0;
    let direcciones = 0;
    for (let vez = 0; vez < 6; vez++)
      for (const texto of TEXTOS) {
        const pedir = vi.fn(async () => LISTA('a'));
        const h = renderHook(() => useSugerenciasDireccion({ pedir: pedir as never }));
        for (const k of teclas(texto, 36.2, 0.8, r)) {
          act(() => h.result.current.buscar(k.texto));
          await pasar(k.ms);
        }
        await pasar(2000);
        // Siempre se busca lo último escrito.
        expect(h.result.current.sugerencias).toHaveLength(1);
        consultas += pedir.mock.calls.length;
        direcciones++;
        h.unmount();
      }
    expect(consultas / direcciones).toBeLessThan(4);
  });

  it('si lo escrito vuelve a ser lo mismo no pregunta otra vez y la lista sigue ahí', async () => {
    const pedir = vi.fn(async (_m: string, ruta: string) =>
      LISTA(new URL(ruta, 'https://x.test').searchParams.get('q') ?? ''),
    );
    const { result } = renderHook(() => useSugerenciasDireccion({ pedir: pedir as never }));
    act(() => result.current.buscar('sambil'));
    await pasar(600);
    // Un espacio de más, una mayúscula, y una letra escrita y borrada enseguida.
    for (const t of ['sambil ', 'Sambil', 'sambilx', 'sambil']) {
      act(() => result.current.buscar(t));
      await pasar(100);
    }
    await pasar(1000);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(result.current.buscando).toBe(false);
    expect(result.current.sugerencias.map((x) => x.id)).toEqual(['sambil']);
    // Otra cosa sí se pregunta, y borrar hasta vacío quita la lista.
    act(() => result.current.buscar('sambil valencia'));
    await pasar(600);
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(result.current.sugerencias.map((x) => x.id)).toEqual(['sambil valencia']);
    act(() => result.current.buscar(''));
    expect(result.current.sugerencias).toEqual([]);
  });

  it('al elegir, lo que estaba por buscarse o en camino no reabre la lista', async () => {
    const pedir = vi.fn(async (_m: string, ruta: string) => {
      if (ruta.includes('/punto/')) return { direccion: 'Plaza', punto: { lat: 10.18, lng: -68 } };
      await new Promise((r) => setTimeout(r, 300));
      return LISTA('a');
    });
    const buscadas = () => pedir.mock.calls.filter(([, r]) => !r.includes('/punto/')).length;
    const { result } = renderHook(() => useSugerenciasDireccion({ pedir: pedir as never }));
    act(() => result.current.buscar('plaza'));
    await pasar(900);
    for (const [texto, espera, van] of [
      ['plaza b', 200, 1], // todavía no salía: no se paga
      ['plaza bo', 600, 2], // ya iba en camino: no reabre
    ] as const) {
      act(() => result.current.buscar(texto));
      await pasar(espera);
      await act(async () => void (await result.current.elegir('a')));
      await pasar(2000);
      expect(buscadas()).toBe(van);
      expect(result.current.sugerencias).toEqual([]);
      expect(result.current.buscando).toBe(false);
    }
  });

  it('si falló se vuelve a preguntar; si cambió la ciudad de la persona, también', async () => {
    let falla = true;
    const pedir = vi.fn(async () => {
      if (falla) throw new Error('sin red');
      return LISTA('a');
    });
    const { result, rerender } = renderHook(
      ({ lat }) => useSugerenciasDireccion({ pedir: pedir as never, cerca: { lat, lng: -68 } }),
      { initialProps: { lat: 10.18 } },
    );
    act(() => result.current.buscar('plaza'));
    await pasar(600);
    falla = false;
    act(() => result.current.buscar('plaza'));
    await pasar(600);
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(result.current.sugerencias).toHaveLength(1);
    rerender({ lat: 8.62 });
    act(() => result.current.buscar('plaza'));
    await pasar(600);
    expect(pedir).toHaveBeenCalledTimes(3);
  });
});
