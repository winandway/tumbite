// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { numeroEmergencia } from '@tumbite/compartido';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países · Driver. Sin señal la app no sabe la zona
 * de la cuenta: el número sale del país que se guardó la última vez, y si nunca se supo, del 911.
 */
const disco = vi.hoisted(() => new Map<string, string>());
vi.mock('./almacen', () => ({
  almacenTelefono: {
    leer: async (k: string) => disco.get(k) ?? null,
    guardar: async (k: string, v: string) => void disco.set(k, v),
  },
}));
const { llavePaisEmergencia, usePaisEmergencia } = await import('./paisEmergencia');

beforeEach(() => disco.clear());
afterEach(cleanup);

it('recuerda el país: la próxima vez que se abre sin señal, el número es el de su país', async () => {
  const conSenal = renderHook(() => usePaisEmergencia('ana', 'CO'));
  expect(conSenal.result.current).toBe('CO');
  await waitFor(() => expect(disco.get(llavePaisEmergencia('ana'))).toBe('CO'));
  conSenal.unmount();
  const sinSenal = renderHook(() => usePaisEmergencia('ana', null));
  await waitFor(() => expect(sinSenal.result.current).toBe('CO'));
  expect(numeroEmergencia(sinSenal.result.current)).toBe('123');
});

it('si nunca se supo el país, llama al 911', () => {
  const { result } = renderHook(() => usePaisEmergencia('ana', null));
  expect(numeroEmergencia(result.current)).toBe('911');
});

it('al cambiar de cuenta no queda el país de la anterior, ni en la misma pantalla', async () => {
  disco.set(llavePaisEmergencia('ana'), 'CO');
  const { result, rerender } = renderHook(
    ({ cuenta }: { cuenta: string }) => usePaisEmergencia(cuenta, null),
    { initialProps: { cuenta: 'ana' } },
  );
  await waitFor(() => expect(result.current).toBe('CO'));
  rerender({ cuenta: 'luis' });
  expect(result.current).toBeNull();
  await waitFor(() => expect(numeroEmergencia(result.current)).toBe('911'));
});
