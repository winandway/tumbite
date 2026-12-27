// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

/** C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. El enlace del correo cuando la carga ya es su flete. */
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('react-native', () => ({
  View: (p: { children?: never }) => createElement('div', null, p.children),
  Pressable: () => null,
}));
vi.mock('@tumbite/movil', async () => {
  const { useEffect } = await import('react');
  const api = { pedir };
  const usuario = { id: 'u1' };
  const nada = () => null;
  return {
    useSesion: () => ({ api, idioma: 'es', usuario }),
    useSondeo: (f: () => unknown) => useEffect(() => void f(), [f]),
    AnchoDriver: nada,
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
  CargasPublicadas: (p: { primera?: string }) => createElement('p', null, `cargas ${p.primera}`),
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
