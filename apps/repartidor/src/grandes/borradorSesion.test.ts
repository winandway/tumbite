// @vitest-environment jsdom
import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useBorradorRecarga } from './borradorRecarga';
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
