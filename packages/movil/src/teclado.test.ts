// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { createElement, type ReactNode, type Ref, useImperativeHandle } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

type P = {
  children?: ReactNode;
  style?: { paddingBottom?: number };
  onLayout?: () => void;
  ref?: Ref<unknown>;
};
const { medir } = vi.hoisted(() => ({ medir: { ya: () => {} } }));
vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
  Keyboard: {},
  View: ({ children, style, onLayout, ref }: P) => {
    useImperativeHandle(ref, () => ({
      measureInWindow: (f: (x: number, y: number, a: number, b: number) => void) =>
        f(0, 60, 375, 600),
    }));
    medir.ya = () => onLayout?.();
    return createElement(
      'div',
      { 'data-testid': 'caja', 'data-abajo': style?.paddingBottom },
      children,
    );
  },
}));
const { BotonSobreTeclado } = await import('./teclado');

afterEach(cleanup);
describe('C-CAMIONES-ASISTENTE · el botón encima del teclado', () => {
  it('en Safari la pantalla se encoge justo lo que tapa el teclado, y al cerrarlo vuelve entera', () => {
    const vista = Object.assign(new EventTarget(), { height: 700, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: vista, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true });
    render(createElement(BotonSobreTeclado, null, 'pie'));
    act(() => medir.ya());
    const hueco = () => screen.getByTestId('caja').getAttribute('data-abajo');
    const mover = (alto: number) =>
      act(() => {
        vista.height = alto;
        vista.dispatchEvent(new Event('resize'));
      });
    expect(hueco()).toBe('0');
    mover(400);
    // La pantalla termina en 660 y el teclado empieza en 400.
    expect(hueco()).toBe('260');
    mover(700);
    expect(hueco()).toBe('0');
  });
});
