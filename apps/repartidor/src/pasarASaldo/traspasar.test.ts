import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '@tumbite/compartido';
import { traspasar } from './traspasar';

const datos = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (k: string) => datos.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => {
      datos.set(k, v);
    }),
    removeItem: vi.fn(async (k: string) => {
      datos.delete(k);
    }),
  },
}));
import AsyncStorage from '@react-native-async-storage/async-storage';

describe('Confirmación de un traspaso de Driver', () => {
  const pedir = vi.fn();
  const api = { pedir } as unknown as Api;
  beforeEach(() => {
    datos.clear();
    pedir.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('al cerrar y volver, reusa solo la solicitud de la misma cuenta, moneda y monto', async () => {
    pedir.mockRejectedValueOnce(new Error('sin respuesta'));
    await expect(traspasar(api, 'u1', 'USD', 100)).rejects.toThrow('sin respuesta');
    const clave = pedir.mock.calls[0]?.[3].cabeceras['idempotency-key'];
    expect(clave).toMatch(/^[a-zA-Z0-9_-]{8,80}$/);
    vi.resetModules();
    const { traspasar: volver } = await import('./traspasar');
    pedir.mockResolvedValue({ monto: 100 });
    await volver(api, 'u2', 'USD', 100);
    await volver(api, 'u1', 'EUR', 100);
    pedir.mockResolvedValueOnce({ monto: 50 });
    await volver(api, 'u1', 'USD', 50);
    for (const llamada of pedir.mock.calls.slice(1))
      expect(llamada[3].cabeceras['idempotency-key']).not.toBe(clave);
    pedir.mockResolvedValueOnce({ monto: 100, repetido: true });
    expect(await volver(api, 'u1', 'USD', 100)).toEqual({ monto: 100, repetido: true });
    expect(pedir.mock.calls[4]?.[3].cabeceras['idempotency-key']).toBe(clave);
    expect(datos.size).toBe(0);
    await volver(api, 'u1', 'USD', 100);
    expect(pedir.mock.calls[5]?.[3].cabeceras['idempotency-key']).not.toBe(clave);
  });
  it('un doble toque en la misma cuenta no envía dos veces', async () => {
    pedir.mockResolvedValue({ monto: 50 });
    const a = traspasar(api, 'u1', 'USD', 50);
    expect(await traspasar(api, 'u1', 'USD', 50)).toBe('ocupado');
    expect(await a).toEqual({ monto: 50 });
    expect(pedir).toHaveBeenCalledTimes(1);
  });
  it('sin sesión o sin poder guardar el intento no se envía nada', async () => {
    expect(await traspasar(api, undefined, 'USD', 100)).toBe('sinCuenta');
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('sin espacio'));
    expect(await traspasar(api, 'u1', 'USD', 100)).toBe('sinGuardar');
    expect(aviso).toHaveBeenCalled();
    expect(pedir).not.toHaveBeenCalled();
  });
});
