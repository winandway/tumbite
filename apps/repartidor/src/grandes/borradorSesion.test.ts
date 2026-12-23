// @vitest-environment jsdom
import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useBorradorRecarga } from './borradorRecarga';
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('@tumbite/movil/src/llavero', () => {
  let valor: string | null = null;
  return {
    llavero: {
      leer: async () => valor,
      guardar: async (_: string, v: string) => {
        valor = v;
      },
      borrar: async () => {
        valor = null;
      },
    },
  };
});
afterEach(cleanup);
it('conserva el formulario durante la navegación pero aísla cuenta, descarte y respuestas tardías', () => {
  const { result, rerender } = renderHook((id: string) => useBorradorRecarga(id), {
    initialProps: 'a',
  });
  const anterior = result.current;
  act(() => {
    anterior.setMonto('5');
    anterior.setCaptura('adjunto');
    anterior.setReferencia('texto');
    anterior.setBanco('banco');
    anterior.setAbierto(true);
    anterior.setPagadoEn('USD');
  });
  rerender('a');
  expect(result.current).toMatchObject({
    monto: '5',
    captura: 'adjunto',
    referencia: 'texto',
    banco: 'banco',
    abierto: true,
    pagadoEn: 'USD',
  });
  const vacio = {
    monto: '',
    captura: '',
    referencia: '',
    banco: '',
    abierto: false,
    pagadoEn: 'VES',
  };
  act(() => result.current.descartar());
  act(() => anterior.setCaptura('tarde'));
  expect(result.current).toMatchObject(vacio);
  const otra = result.current;
  act(() => otra.setReferencia('privada'));
  rerender('b');
  act(() => otra.setBanco('tarde'));
  expect(result.current).toMatchObject(vacio);
  act(() => result.current.setMonto('8'));
  act(() => otra.descartar());
  expect(result.current.monto).toBe('8');
  rerender('a');
  expect(result.current).toMatchObject(vacio);
});

it('restaura tras morir el proceso sin almacenar la foto y caduca a los 30 minutos', async () => {
  const uno = renderHook(() => useBorradorRecarga('a'));
  await act(async () => {
    uno.result.current.setMonto('12');
    uno.result.current.setReferencia('texto');
    uno.result.current.setBanco('1010');
    uno.result.current.setCaptura('privado');
  });
  uno.unmount();
  const dos = renderHook(() => useBorradorRecarga('a'));
  await act(async () => {});
  expect(dos.result.current).toMatchObject({
    monto: '12',
    referencia: 'texto',
    banco: '1010',
    captura: '',
  });
  dos.unmount();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 60 * 1000);
  const tres = renderHook(() => useBorradorRecarga('a'));
  await act(async () => {});
  expect(tres.result.current.monto).toBe('');
  vi.restoreAllMocks();
});
it('elimina al descartar y al cambiar de cuenta incluso si vuelve la primera', async () => {
  const montar = async (id: string) => {
    const vista = renderHook(() => useBorradorRecarga(id));
    await act(async () => {});
    return vista;
  };
  const a = await montar('a');
  await act(async () => a.result.current.setMonto('7'));
  await act(async () => a.result.current.descartar());
  a.unmount();
  const b = await montar('a');
  expect(b.result.current.monto).toBe('');
  await act(async () => b.result.current.setReferencia('privada'));
  b.unmount();
  const c = await montar('b');
  expect(c.result.current.referencia).toBe('');
  c.unmount();
  const d = await montar('a');
  expect(d.result.current.referencia).toBe('');
});
