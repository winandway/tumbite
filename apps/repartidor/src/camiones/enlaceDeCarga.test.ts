// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

/** C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. El enlace del correo cuando la carga ya es su flete. */
const { pedir, oyen, ventana } = vi.hoisted(() => ({
  pedir: vi.fn(),
  oyen: new Map<string, (e: unknown) => void>(),
  ventana: { height: 914, fontScale: 1 },
}));
vi.mock('react-native', () => ({
  View: (p: { children?: never }) => createElement('div', null, p.children),
  Pressable: () => null,
  Platform: { OS: 'android' },
  Keyboard: {
    addListener: (n: string, f: (e: unknown) => void) => {
      oyen.set(n, f);
      return { remove: () => undefined };
    },
  },
  useWindowDimensions: () => ventana,
  // En el navegador la ventana ya viene sin el teclado: el tamaño del teléfono lo dice la pantalla.
  Dimensions: { get: (de: string) => (de === 'screen' ? ventana : { height: 400 }) },
}));
vi.mock('@tumbite/movil', async () => {
  const { useEffect } = await import('react');
  const api = { pedir };
  const usuario = { id: 'u1' };
  const nada = () => null;
  return {
    useSesion: () => ({ api, idioma: 'es', usuario }),
    useSondeo: (f: () => unknown) => useEffect(() => void f(), [f]),
    AnchoDriver: () => createElement('i', null, 'pestañas'),
    AvisoCorreo: nada,
    CabeceraDriverPantalla: nada,
    Icono: nada,
    SegmentadoDriver: nada,
    Text: nada,
    COLOR: {},
    DK: {},
    LETRA: {},
  };
});
vi.mock('./memoriaCargas', () => ({
  cerrarCorreo: () => undefined,
  correoCerrado: async () => true,
  marcarVistas: async () => undefined,
}));
vi.mock('./piezas', () => ({ falloDe: String, useTextos: () => ({}) }));
vi.mock('./ChatCarga', () => ({ ChatCarga: () => null }));
vi.mock('./MiAviso', () => ({ MiAviso: () => null }));
vi.mock('./CargasPublicadas', () => ({
  CargasPublicadas: (p: { primera?: string; alEscribirPrecio: () => void }) =>
    createElement('p', { onClick: p.alEscribirPrecio }, `cargas ${p.primera}`),
}));
vi.mock('./MisFletes', () => ({
  MisFletes: (p: { primero?: string }) => createElement('p', null, `flete ${p.primero}`),
}));
import { Camiones } from './Camiones';

const abrir = (abiertas: string[], contratos: { id: string; cargaId: string }[]) => {
  pedir.mockImplementation(async (_m: string, ruta: string) =>
    ruta.endsWith('/cargas')
      ? { cargas: abiertas.map((id) => ({ id })) }
      : ruta.endsWith('/contratos')
        ? { contratos }
        : {},
  );
  render(
    createElement(Camiones, {
      destino: { seccion: 'cargas', cargaId: 'c1' },
      alSalir: () => undefined,
      alRecargar: () => undefined,
    } as never),
  );
};
beforeEach(() => {
  cleanup();
  pedir.mockReset();
});

it.each([
  ['en un teléfono alto con letra normal se quedan', 914, 1, true],
  ['en uno bajo (360 × 640) se recogen', 640, 1, false],
  ['con la letra al doble se recogen', 914, 2, false],
])(
  'C-CAMIONES-LEVES-ANDROID: las pestañas con el teclado abierto: %s',
  async (_n, height, fontScale, quedan) => {
    Object.assign(ventana, { height, fontScale });
    abrir(['c1'], []);
    expect(await screen.findByText('cargas c1')).toBeTruthy();
    const lista = screen.getByText('cargas c1');
    expect(screen.queryByText('pestañas')).not.toBeNull();
    const abre = () =>
      act(() => oyen.get('keyboardDidShow')?.({ endCoordinates: { height: 270, screenY: 370 } }));
    act(() => lista.click());
    abre();
    expect(screen.queryByText('pestañas') !== null).toBe(quedan);
    // La lista es la misma: si se montara otra vez, se perdería la casilla donde escribe.
    expect(screen.getByText('cargas c1')).toBe(lista);
    act(() => oyen.get('keyboardDidHide')?.({}));
    expect(screen.queryByText('pestañas')).not.toBeNull();
    // Ahora escribe en otra casilla, la de su correo, que está ahí arriba: no se le quita.
    abre();
    expect(screen.queryByText('pestañas')).not.toBeNull();
  },
);

it('si la carga del enlace ya es su flete, abre ese flete', async () => {
  abrir(['c2'], [{ id: 'a1', cargaId: 'c1' }]);
  expect(await screen.findByText('flete a1')).toBeTruthy();
});

it('si sigue abierta, o ya no es suya, se queda en las cargas', async () => {
  abrir(['c1'], [{ id: 'a1', cargaId: 'c1' }]);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText('cargas c1')).toBeTruthy();
  cleanup();
  abrir(['c2'], [{ id: 'a9', cargaId: 'c9' }]);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText('cargas c1')).toBeTruthy();
});
