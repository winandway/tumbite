// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi, _azarSondeo, avisarRed, reanudarSondeos } from '@tumbite/compartido';

/**
 * C-PAPELES-SE-RECUPERAN (T3, 23 dic 2026, Gerencia; captura a7 del tren f3558841f0) — todos los
 * países · Driver. «No pudimos cargar tus papeles» se quedaba aunque volviera la señal: solo se
 * releía con «Reintentar». Ahora se relee sola (espera creciente, al volver la red y al volver a la
 * app), una lectura a la vez, y lo ya leído no se pierde. Vista en ROJO antes del arreglo.
 */
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Pressable: () => null,
  View: () => null,
}));
vi.mock('@tumbite/movil', () => ({
  Boton: () => null,
  COLOR: {},
  FUENTE: {},
  Icono: () => null,
  Text: () => null,
}));
vi.mock('../piezas/esperaCiudadTextos', () => ({ textoCara: () => ({}) }));
vi.mock('./AsistentePapeles', () => ({ useMiniaturas: () => ({}) }));
vi.mock('./Horma', () => ({ AnilloPerfil: () => null }));

const { usePapeles } = await import('./TusPapeles');

const sinRed = () => {
  avisarRed(false);
  return Promise.reject(new ErrorApi('Sin conexión.', 0));
};
const papeles = { pasos: [] } as never;
/** La API de la sesión es la misma en cada pintada (como `useSesion`). */
function renderHookPapeles(pedir: ReturnType<typeof vi.fn>) {
  const api = { pedir } as never;
  return renderHook(() => usePapeles(api));
}

describe('C-PAPELES-SE-RECUPERAN', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    _azarSondeo(() => 1);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sin señal al abrir: se relee sola con espera creciente y, al volver la red, se recupera', async () => {
    const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(sinRed);
    const { result } = renderHookPapeles(pedir);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.error).not.toBe('');
    expect(pedir).toHaveBeenCalledTimes(1);
    // Se vuelve a leer sola (sin tocar «Reintentar»).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(pedir).toHaveBeenCalledTimes(2);
    // Espera creciente: la tercera no sale a los 5 s siguientes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(pedir).toHaveBeenCalledTimes(2);
    // Vuelve la red: relee ya (dentro de los 3 s repartidos) y se quita el error.
    pedir.mockImplementation(async () => papeles);
    await act(async () => {
      avisarRed(true);
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(pedir).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBe('');
    expect(result.current.v).toBe(papeles);
    // Con los papeles leídos deja de releer sola.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(pedir).toHaveBeenCalledTimes(3);
  });

  it('al volver a la app también relee; nunca dos lecturas a la vez', async () => {
    let soltar: () => void = () => {};
    const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(sinRed);
    const { result } = renderHookPapeles(pedir);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    const antes = pedir.mock.calls.length;
    // Una lectura que tarda: mientras tanto, «Reintentar» y volver a la app no abren otra.
    pedir.mockImplementation(() => new Promise((ok) => (soltar = () => ok(papeles))));
    await act(async () => {
      reanudarSondeos('todo');
      await vi.advanceTimersByTimeAsync(1);
      void result.current.recargar();
      reanudarSondeos('todo');
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(pedir.mock.calls.length).toBe(antes + 1);
    await act(async () => {
      soltar();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.v).toBe(papeles);
  });

  it('tras una subida con otra lectura en camino, se lee de nuevo al acabar esa (una sola vez)', async () => {
    const soltar: ((v: unknown) => void)[] = [];
    const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(
      () => new Promise((ok) => soltar.push(ok)),
    );
    const { result } = renderHookPapeles(pedir);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    // La lectura en camino salió ANTES de la subida: su respuesta no trae la foto nueva.
    const conFoto = { pasos: [{ paso: 'cara' }] };
    let a: unknown;
    let b: unknown;
    await act(async () => {
      void result.current.recargar().then((r) => (a = r));
      void result.current.recargar().then((r) => (b = r));
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(pedir).toHaveBeenCalledTimes(1);
    await act(async () => {
      soltar[0]?.(papeles);
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(pedir).toHaveBeenCalledTimes(2);
    await act(async () => {
      soltar[1]?.(conFoto);
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(a).toBe(conFoto);
    expect(b).toBe(conFoto);
    expect(result.current.v).toBe(conFoto);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('si ya había papeles leídos, una relectura fallida los conserva y no muestra el error', async () => {
    const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => papeles);
    const { result } = renderHookPapeles(pedir);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.v).toBe(papeles);
    pedir.mockImplementation(sinRed);
    await act(async () => {
      await result.current.recargar();
    });
    expect(result.current.v).toBe(papeles);
    expect(result.current.error).toBe('');
  });
});
