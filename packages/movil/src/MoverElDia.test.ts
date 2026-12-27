// @vitest-environment jsdom
import { createElement, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** C-CAMIONES-PERMISOS (26 dic 2026) — Venezuela: mover el día de un flete contratado sin perder el acuerdo. */
type P = Record<string, unknown> & { children?: ReactNode };
const pedir = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock('react-native', () => ({
  View: (p: P) => createElement('div', { 'data-testid': p.testID }, p.children),
  Pressable: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
}));
vi.mock('./diseno', () => ({ Text: (p: P) => createElement('span', {}, p.children) }));
vi.mock('./tokens', () => ({ COLOR: {}, LETRA: {} }));
vi.mock('./sesion', () => ({ useSesion: () => ({ api: { pedir } }) }));
vi.mock('./ui', () => ({
  Boton: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
}));
vi.mock('./CampoFecha', () => ({
  CampoFecha: (p: P) =>
    createElement('input', {
      'data-testid': p.testID,
      value: p.valor as string,
      onChange: (x: { target: { value: string } }) =>
        (p.cambiar as (v: string) => void)(x.target.value),
    }),
}));
import { MoverElDia } from './MoverElDia';

const alCambiar = vi.fn();
const A = {
  id: 'a1',
  dia: '2026-12-28',
  paso: 'contratado' as const,
  enDisputa: false,
  cliente: 'Ana',
  conductor: 'Luis',
  diaPropuesto: null as { dia: string; por: 'cliente' | 'conductor' } | null,
};
const ver = (a: Partial<typeof A> | object = {}, soy: 'cliente' | 'conductor' = 'cliente') =>
  render(
    createElement(MoverElDia, {
      acuerdo: { ...A, ...a } as typeof A,
      soy,
      idioma: 'es',
      alCambiar,
      nota: (dia: string) => createElement('i', { 'data-testid': 'nota' }, dia),
    }),
  );
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('C-CAMIONES-PERMISOS · mover el día', () => {
  it('propone un día y se lo manda al otro', async () => {
    ver();
    fireEvent.click(screen.getByTestId('camiones-dia-mover'));
    fireEvent.change(screen.getByTestId('camiones-dia-nuevo'), { target: { value: '2027-01-02' } });
    expect(screen.getByTestId('nota').textContent).toBe('2027-01-02');
    expect(screen.getByTestId('camiones-dia-proponer').textContent).toBe('Proponérselo a Luis');
    fireEvent.click(screen.getByTestId('camiones-dia-proponer'));
    await waitFor(() => expect(alCambiar).toHaveBeenCalled());
    expect(pedir).toHaveBeenCalledWith('POST', '/datos/camiones/acuerdos/a1/dia', {
      dia: '2027-01-02',
    });
  });

  it('el otro ve el día y contesta con ese mismo; quien lo propuso solo puede quitarlo', async () => {
    const diaPropuesto = { dia: '2027-01-02', por: 'cliente' as const };
    ver({ diaPropuesto }, 'conductor');
    expect(screen.getByTestId('camiones-dia-propuesto').textContent).toContain(
      'Ana te propone mover el flete',
    );
    fireEvent.click(screen.getByTestId('camiones-dia-aceptar'));
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('POST', '/datos/camiones/acuerdos/a1/dia/respuesta', {
        acepta: true,
        dia: '2027-01-02',
      }),
    );
    cleanup();
    ver({ diaPropuesto });
    expect(screen.queryByTestId('camiones-dia-aceptar')).toBeNull();
    expect(screen.getByTestId('camiones-dia-espera').textContent).toContain('sigue para el');
    expect(screen.getByTestId('camiones-dia-retirar')).toBeTruthy();
  });

  it('con la carga recogida o el flete en revisión no se ofrece', () => {
    expect(ver({ paso: 'recogida' }).container.innerHTML).toBe('');
    cleanup();
    expect(ver({ enDisputa: true }).container.innerHTML).toBe('');
  });
});
