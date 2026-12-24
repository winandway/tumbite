// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RECHAZO-NO-SE-PIERDE (23 dic 2026): en Android, abrir un aviso del sistema cierra el que estaba
 * puesto. El del paso no aceptado se daba por leído aunque lo hubiera cerrado otro aviso.
 */
type Boton = { onPress: () => void };
type Opciones = { cancelable: boolean; onDismiss: () => void };
const h = vi.hoisted(() => ({
  sistema: { OS: 'android' },
  alert: vi.fn(),
  alVolver: null as null | ((e: string) => void),
}));
vi.mock('react-native', () => ({
  Alert: { alert: h.alert },
  Platform: h.sistema,
  AppState: {
    addEventListener: (_e: string, f: (e: string) => void) => {
      h.alVolver = f;
      return { remove: () => (h.alVolver = null) };
    },
  },
}));
import { REPETIR_AVISO_MS, useAvisoPasoDevuelto } from './avisoPasoDevuelto';

const uno = { paso: 'terminar' as const, operacionId: 'op-1', mensaje: 'Uno' };
const dos = { paso: 'terminar' as const, operacionId: 'op-2', mensaje: 'Dos' };
const puesto = (n = h.alert.mock.calls.length - 1) => {
  const [, mensaje, botones, opciones] = h.alert.mock.calls[n] as [
    string,
    string,
    Boton[],
    Opciones,
  ];
  return { mensaje, entendido: botones[0]!.onPress, opciones };
};

beforeEach(() => {
  vi.useFakeTimers();
  h.alert.mockClear();
  h.sistema.OS = 'android';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('C-RECHAZO-NO-SE-PIERDE: el aviso en pantalla', () => {
  it('solo «Entendido» lo da por leído; si otro aviso lo cierra, vuelve a salir', () => {
    const leido = vi.fn();
    renderHook(() => useAvisoPasoDevuelto(uno, leido, 'es'));
    expect(puesto().opciones.cancelable).toBe(false);
    act(() => puesto().opciones.onDismiss());
    expect(leido).not.toHaveBeenCalled();
    expect(h.alert).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(REPETIR_AVISO_MS));
    expect(h.alert).toHaveBeenCalledTimes(2);
    puesto().entendido();
    expect(leido).toHaveBeenCalledTimes(1);
  });

  it('al volver la app al frente sale otra vez, y cerrar el viejo no lo repite sin fin', () => {
    renderHook(() => useAvisoPasoDevuelto(uno, () => undefined, 'es'));
    act(() => h.alVolver?.('active'));
    expect(h.alert).toHaveBeenCalledTimes(2);
    act(() => puesto(0).opciones.onDismiss());
    act(() => void vi.advanceTimersByTime(REPETIR_AVISO_MS * 3));
    expect(h.alert).toHaveBeenCalledTimes(2);
  });

  it('en iPhone el sistema no cierra los avisos: volver a la app no apila copias', () => {
    h.sistema.OS = 'ios';
    renderHook(() => useAvisoPasoDevuelto(uno, () => undefined, 'es'));
    act(() => h.alVolver?.('active'));
    act(() => h.alVolver?.('active'));
    expect(h.alert).toHaveBeenCalledTimes(1);
  });

  it('leído el primero sale el siguiente, y sin avisos no se repite nada', () => {
    const { rerender } = renderHook(
      ({ d }: { d: typeof uno | null }) => useAvisoPasoDevuelto(d, () => undefined, 'es'),
      { initialProps: { d: uno as typeof uno | null } },
    );
    rerender({ d: uno });
    expect(h.alert).toHaveBeenCalledTimes(1);
    rerender({ d: dos });
    expect(puesto().mensaje).toBe('Dos');
    rerender({ d: null });
    act(() => h.alVolver?.('active'));
    act(() => void vi.advanceTimersByTime(REPETIR_AVISO_MS * 2));
    expect(h.alert).toHaveBeenCalledTimes(2);
  });
});
