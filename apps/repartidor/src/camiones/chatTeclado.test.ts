// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { type ReactNode, type Ref, createElement, useImperativeHandle } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMIONES-LEVES-ANDROID (27 dic 2026) — Venezuela. El chat del camionero con el teclado abierto: la
 * casilla queda encima y a la vista está siempre el último mensaje, también al volver del acuerdo.
 */
type P = Record<string, unknown> & { children?: ReactNode; ref?: Ref<unknown> };
type Desliza = { contentOffset: { y: number } } & Record<
  'layoutMeasurement' | 'contentSize',
  { height: number }
>;
const { teclado, alFinal, pedir, lista, caja, letra } = vi.hoisted(() => ({
  teclado: new Map<string, (e?: unknown) => void>(),
  alFinal: vi.fn(),
  pedir: vi.fn(),
  lista: { p: {} as Record<string, unknown> },
  caja: { p: {} as Record<string, unknown> },
  letra: { fontScale: 1 },
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  useWindowDimensions: () => letra,
  Keyboard: {
    addListener: (n: string, f: never) => {
      teclado.set(n, f);
      return { remove: () => teclado.delete(n) };
    },
  },
  Pressable: () => null,
  View: function View(p: P) {
    // La caja del teclado mide de 80 a 826: debajo queda la barra de las pestañas.
    useImperativeHandle(p.ref, () => ({
      measureInWindow: (f: (...n: number[]) => void) => f(0, 80, 411, 746),
    }));
    if (p.onLayout) caja.p = p;
    return createElement('div', { 'data-testid': p.testID }, p.children);
  },
  ScrollView: function ScrollView(p: P) {
    useImperativeHandle(p.ref, () => ({ scrollToEnd: alFinal }));
    lista.p = p;
    return createElement('div', { 'data-testid': p.testID }, p.children);
  },
  TextInput: (p: P) => createElement('textarea', { 'data-testid': p.testID, readOnly: true }),
}));
vi.mock('@tumbite/movil', async () => {
  const { useEffect } = await import('react');
  const pieza = (p: P) =>
    createElement('div', { 'data-testid': p.testID }, (p.texto as string) ?? p.children);
  const api = { pedir };
  const usuario = { id: 'u1' };
  const piezas: Record<string, unknown> = {
    useSesion: () => ({ api, idioma: 'es', usuario }),
    almacenTelefono: {
      leer: () => Promise.resolve(null),
      guardar: () => Promise.resolve(),
      borrar: () => Promise.resolve(),
    },
    alSalirTelefono: () => () => undefined,
    useSondeo: (f: () => unknown) => useEffect(() => void f(), [f]),
    mensajeError: (x: unknown) => String(x),
  };
  return new Proxy(piezas, {
    has: () => true,
    get: (o, k) =>
      typeof k !== 'string' || k === 'then'
        ? undefined
        : (o[k] ??
          (/^[A-Z][a-z]/.test(k)
            ? pieza
            : new Proxy({}, { get: (_, c) => (c === Symbol.toPrimitive ? () => '' : undefined) }))),
  });
});
vi.mock('./FormularioAcuerdo', () => ({ FormularioAcuerdo: () => null }));
import { ChatCarga } from './ChatCarga';
import { EncimaDelTeclado } from './teclado';

const CHAT = {
  cliente: 'Ana',
  bloqueaste: false,
  acuerdo: null,
  carga: { estado: 'abierta', dia: '2026-12-29', que: 'Una nevera', recoger: 'A', entregar: 'B' },
  mensajes: [
    { id: 'm1', de: 'cliente', texto: 'Hola' },
    { id: 'm2', de: 'conductor', texto: 'Buenas' },
  ],
};
const nada = () => undefined;
const desliza = (y: number) =>
  act(() =>
    (lista.p.onScroll as (e: { nativeEvent: Desliza }) => void)({
      nativeEvent: {
        contentOffset: { y },
        layoutMeasurement: { height: 400 },
        contentSize: { height: 1000 },
      },
    }),
  );
const mide = () => act(() => (lista.p.onLayout as () => void)());

async function abrir() {
  render(
    createElement(ChatCarga, {
      cargaId: 'c1',
      moneda: 'USD',
      miPrecio: null,
      enAcuerdo: false,
      alAcuerdo: nada,
      alCambiar: nada,
      alVerFlete: nada,
      alRecargar: nada,
    } as never),
  );
  await screen.findByTestId('camiones-mensaje-m2');
  act(() => (lista.p.onContentSizeChange as () => void)());
}

beforeEach(() => {
  cleanup();
  alFinal.mockClear();
  pedir.mockReset().mockResolvedValue(CHAT);
});

describe('C-CAMIONES-LEVES-ANDROID: el chat con el teclado abierto', () => {
  it('sube lo que tapa el teclado, contado desde donde empieza: su alto no incluye la barra de abajo', () => {
    render(createElement(EncimaDelTeclado, null, 'chat'));
    act(() => (caja.p.onLayout as () => void)());
    expect(caja.p.style).toMatchObject({ paddingBottom: 0 });
    act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 270, screenY: 560 } }));
    expect(caja.p.style).toMatchObject({ paddingBottom: 266 });
    act(() => teclado.get('keyboardDidHide')?.());
    expect(caja.p.style).toMatchObject({ paddingBottom: 0 });
  });

  it('la casilla va fuera de los mensajes: los que llegan no la empujan', async () => {
    await abrir();
    const casilla = screen.getByTestId('camiones-chat-casilla');
    const pie = screen.getByTestId('camiones-chat-pie');
    expect(pie.contains(casilla)).toBe(true);
    expect(pie.contains(screen.getByTestId('camiones-mensaje-m2'))).toBe(false);
  });

  it.each([
    ['con letra normal en 320 × 568 cabe y se queda', 1, 285, true],
    ['con la letra al doble en 320 × 568 se recoge', 2, 285, false],
    ['con la letra al doble en 360 × 640 cabe y se queda', 2, 341, true],
  ])('la línea del respaldo mientras escribe: %s', async (_n, fontScale, screenY, queda) => {
    letra.fontScale = fontScale;
    await abrir();
    expect(screen.queryByTestId('camiones-respaldo')).not.toBeNull();
    const casilla = screen.getByTestId('camiones-chat-casilla');
    act(() => teclado.get('keyboardDidShow')?.({ endCoordinates: { height: 270, screenY } }));
    expect(screen.queryByTestId('camiones-respaldo') !== null).toBe(queda);
    // Es la misma casilla: si se montara otra vez, se cerraría el teclado.
    expect(screen.getByTestId('camiones-chat-casilla')).toBe(casilla);
    act(() => teclado.get('keyboardDidHide')?.());
    expect(screen.queryByTestId('camiones-respaldo')).not.toBeNull();
    letra.fontScale = 1;
  });

  it('al encogerse sigue en el último mensaje; si está leyendo lo de arriba, no lo mueve', async () => {
    await abrir();
    expect(alFinal).toHaveBeenLastCalledWith({ animated: true });
    desliza(600);
    alFinal.mockClear();
    mide();
    expect(alFinal).toHaveBeenCalledWith({ animated: false });
    desliza(100);
    alFinal.mockClear();
    mide();
    act(() => (lista.p.onContentSizeChange as () => void)());
    expect(alFinal).not.toHaveBeenCalled();
  });
});
