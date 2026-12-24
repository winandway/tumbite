// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { createElement, Fragment, type ReactNode, useEffect } from 'react';
import { expect, it, vi } from 'vitest';
import { cambiarAjusteTemaMapa } from '@tumbite/compartido/src/temaMapa';
import { MarcoViaje } from './MarcoViaje';
import { useColoresViaje } from './coloresViaje';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children),
}));

it('Driver conserva la cámara y permite elegir azul petróleo a mediodía o claro de noche', async () => {
  vi.useFakeTimers();
  const montajes = vi.fn();
  function Camara() {
    const colores = useColoresViaje();
    useEffect(() => {
      montajes();
    }, []);
    return createElement(
      'output',
      null,
      colores ? [colores.letrero, colores.ruta, colores.puntero, colores.boton].join(' ') : 'dia',
    );
  }
  const pantalla = (enMapa = true) =>
    createElement(MarcoViaje, { enMapa, punto: { lat: 8.62, lng: -71.65 } }, createElement(Camara));
  try {
    vi.setSystemTime(new Date('2026-12-24T17:00:00Z'));
    await cambiarAjusteTemaMapa('auto');
    const r = render(pantalla());
    const tinta = () => r.container.textContent;
    const petroleo = '#015879 #00A8E0 #175E76 #02070D';
    expect(tinta()).toBe('dia');
    await act(() => cambiarAjusteTemaMapa('oscuro'));
    expect(tinta()).toBe(petroleo);
    r.rerender(pantalla(false));
    expect(tinta()).toBe('dia');
    r.rerender(pantalla());
    await act(() => cambiarAjusteTemaMapa('auto'));
    expect(tinta()).toBe('dia');
    vi.setSystemTime(new Date('2026-12-25T03:00:00Z'));
    await act(() => vi.advanceTimersByTimeAsync(60000));
    expect(tinta()).toBe(petroleo);
    await act(() => cambiarAjusteTemaMapa('claro'));
    expect(tinta()).toBe('dia');
    expect(montajes).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
    await cambiarAjusteTemaMapa('auto');
    vi.useRealTimers();
  }
});
