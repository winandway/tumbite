// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-ASISTENTE — en la web el pin se pone tocando el mapa. El texto decía «mueve el mapa, el pin
 * marca el punto» sin que hubiera ningún pin: quien escribía un barrio que no está en el mapa se quedaba ahí.
 */
type P = Record<string, unknown> & { children?: ReactNode };
const { idioma } = vi.hoisted(() => ({ idioma: { es: 'es' } }));
const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
vi.mock('react-native', () => ({ View: caja, ScrollView: caja, Pressable: caja }));
vi.mock('@tumbite/movil', () => ({
  C: {},
  Icono: () => null,
  Text: caja,
  Campo: () => null,
  Boton: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar as () => void }),
  useSesion: () => ({ idioma: idioma.es }),
}));
vi.mock('./ubicacion', () => ({ miUbicacion: vi.fn() }));
vi.mock('./ElegirEnMapa', () => ({
  ElegirEnMapa: (p: { textos: { ayuda: string }; cambiarPunto: (x: unknown) => void }) =>
    createElement(
      'div',
      { 'data-testid': 'mapa', onClick: () => p.cambiarPunto({ lat: 8, lng: -71 }) },
      p.textos.ayuda,
    ),
}));
const { PuntoExacto } = await import('./PuntoExacto.web');

afterEach(cleanup);
it.each([
  ['es', 'Toca el mapa'],
  ['en', 'Tap the map'],
])('en %s dice que se toca el mapa, y al confirmar sin pin también', (cual, frase) => {
  idioma.es = cual;
  const confirmar = vi.fn();
  render(
    createElement(PuntoExacto, {
      tipo: 'entrega',
      inicial: { punto: null, direccion: 'Rosa Virginia' },
      confirmar,
      volver: () => undefined,
    }),
  );
  expect(screen.getByTestId('mapa').textContent).toContain(frase);
  fireEvent.click(screen.getByTestId('punto-exacto-confirmar'));
  expect(confirmar).not.toHaveBeenCalled();
  expect(screen.getAllByText((x) => x.includes(frase))).toHaveLength(2);
  fireEvent.click(screen.getByTestId('mapa'));
  fireEvent.click(screen.getByTestId('punto-exacto-confirmar'));
  expect(confirmar.mock.calls[0]?.[0]).toMatchObject({ direccion: 'Rosa Virginia' });
});
