import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reanudarSondeos, _azarSondeo } from '@tumbite/compartido/src/sondeo';
import { marcarRed } from '../estadoRed';
import { recuperarLectura, unaLectura } from './recuperarLectura';

beforeEach(() => {
  vi.useFakeTimers();
  _azarSondeo(() => 1);
});
afterEach(() => {
  marcarRed(true);
  _azarSondeo(Math.random);
  vi.useRealTimers();
});

it.each(['red', 'frente'])(
  'al volver %s se lee enseguida y al acertar se detiene',
  async (origen) => {
    marcarRed(false);
    const leer = vi.fn().mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValue(50);
    const recibir = vi.fn();
    const error = vi.fn();
    const parar = recuperarLectura(leer, recibir, error);
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledTimes(1);
    if (origen === 'red') marcarRed(true);
    else reanudarSondeos();
    await vi.advanceTimersByTimeAsync(1);
    expect(recibir).toHaveBeenCalledWith(50);
    await vi.advanceTimersByTimeAsync(180000);
    expect(leer).toHaveBeenCalledTimes(2);
    parar();
  },
);
it('espacia los intentos y al salir cancela la espera', async () => {
  const leer = vi.fn().mockRejectedValue(new Error('sin conexión'));
  const parar = recuperarLectura(leer, vi.fn(), vi.fn());
  for (const ms of [10000, 20000, 40000, 60000, 60000]) {
    await vi.advanceTimersByTimeAsync(0);
    const anteriores = leer.mock.calls.length;
    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(leer).toHaveBeenCalledTimes(anteriores);
    await vi.advanceTimersByTimeAsync(1);
    expect(leer).toHaveBeenCalledTimes(anteriores + 1);
  }
  parar();
  await vi.advanceTimersByTimeAsync(180000);
  expect(leer).toHaveBeenCalledTimes(6);
});
it('dos intentos comparten un GET y una respuesta tardía no reemplaza la pantalla', async () => {
  let resolver!: (n: number) => void;
  const leer = vi.fn(
    () =>
      new Promise<number>((ok) => {
        resolver = ok;
      }),
  );
  const ref = { current: null };
  const recibir = vi.fn();
  const detener = recuperarLectura(() => unaLectura(ref, leer), recibir, vi.fn());
  await vi.advanceTimersByTimeAsync(0);
  const segunda = unaLectura(ref, leer);
  expect(leer).toHaveBeenCalledTimes(1);
  detener();
  resolver(32);
  expect(await segunda).toBe(32);
  expect(ref.current).toBeNull();
  expect(recibir).not.toHaveBeenCalled();
});

it('al cambiar de zona una respuesta anterior no ocupa ni libera la consulta nueva', async () => {
  const ref = { current: null };
  let resolver!: (n: number) => void;
  const anterior = unaLectura(
    ref,
    () =>
      new Promise<number>((ok) => {
        resolver = ok;
      }),
    'zona-a',
  );
  const leer = vi.fn(async () => 2);
  const nueva = unaLectura(ref, leer, 'zona-b');
  expect(nueva).not.toBe(anterior);
  resolver(1);
  expect(await anterior).toBe(1);
  expect(await nueva).toBe(2);
  expect(leer).toHaveBeenCalledTimes(1);
});
