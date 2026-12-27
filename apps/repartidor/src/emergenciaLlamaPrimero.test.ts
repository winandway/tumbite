// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXTOS_PREGUNTA_PANICO } from '@tumbite/compartido';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países · Driver. Las pantallas de verdad con un
 * servidor COLGADO (no contesta nunca, que no es lo mismo que caído) y un GPS colgado: el marcador se
 * abre en el MISMO toque. Las comprobaciones van justo después del toque, sin esperar nada.
 */
const h = vi.hoisted(() => ({
  abrir: vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(true)),
  gps: vi.fn((): Promise<unknown> => new Promise(() => undefined)),
  deslizar: { fn: (): unknown => undefined },
}));
const caja =
  (tag: string) =>
  ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    createElement(tag, { 'data-testid': testID }, children);
const boton = (p: {
  children?: ReactNode;
  texto?: string;
  testID?: string;
  onPress?: () => void;
  alTocar?: () => void;
}) =>
  createElement(
    'button',
    { 'data-testid': p.testID, onClick: p.alTocar ?? p.onPress },
    p.texto ?? p.children,
  );
vi.mock('react-native', () => ({
  Alert: {
    // La persona contesta «Sí, avisar».
    alert: (_t: string, _m: string, botones: { onPress: () => void }[]) => botones[1]?.onPress(),
  },
  Linking: { openURL: h.abrir },
  Platform: { OS: 'android' },
  Pressable: (p: Parameters<typeof boton>[0]) => boton(p),
  Share: {},
  Switch: () => null,
  TextInput: () => null,
  View: caja('div'),
}));
vi.mock('expo-location', () => ({ getLastKnownPositionAsync: h.gps }));
vi.mock('@tumbite/movil', () => ({
  Boton: boton,
  C: {},
  COLOR_TEXTO_DE_FONDO: '#fff',
  Campo: () => null,
  Deslizador: (p: { alConfirmar: () => unknown }) => {
    h.deslizar.fn = p.alConfirmar;
    return null;
  },
  Text: caja('span'),
  e: {},
}));

const { Seguridad } = await import('./grandes/Seguridad');
const { AyudaPedido } = await import('./grandes/Ayuda');
const { EmergenciaViaje } = await import('./viajes/EmergenciaViaje');

const colgado = () => new Promise<never>(() => undefined);
const pedir = vi.fn<(...a: unknown[]) => Promise<unknown>>(colgado);
/** La misma clave en los tres intentos de un toque. */
const CLAVE = {
  cabeceras: { 'idempotency-key': expect.stringMatching(/^e[a-z0-9]{12,}$/) as string },
};
const SIN_AVISO = TEXTOS_PREGUNTA_PANICO.es.sinAviso;
const pintar = (pieza: unknown, props: Record<string, unknown>) =>
  render(createElement(pieza as never, { api: { pedir }, idioma: 'es', ...props } as never));
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const envios = (ruta: string) => pedir.mock.calls.filter((c) => c[1] === ruta);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  pedir.mockReset().mockImplementation(colgado);
  h.abrir.mockClear();
  h.gps.mockReset().mockImplementation(colgado);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('C-EMERGENCIA-LLAMA-PRIMERO · Seguridad (Driver)', () => {
  it.each([
    ['CO', '123'],
    ['VE', '911'],
    [null, '911'],
  ])('país %s: «Llamar al %s» está de primero y marca sin que el servidor conteste', (pais, n) => {
    const { container } = pintar(Seguridad, { pais });
    // Lo primero que se puede tocar en la pantalla.
    expect(container.querySelector('button')?.textContent).toBe(`Llamar al ${n}`);
    fireEvent.click(screen.getByTestId('seguridad-llamar'));
    expect(h.abrir.mock.calls).toEqual([[`tel:${n}`]]);
  });

  it('deslizar avisa con el GPS colgado; sin respuesta dice que no se pudo y nunca «avisamos»', async () => {
    pintar(Seguridad, { pais: 'VE' });
    await act(async () => {
      void h.deslizar.fn();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(envios('/datos/repartidor/emergencia')).toHaveLength(1);
    expect(envios('/datos/repartidor/emergencia')[0]?.slice(2)).toEqual([{}, CLAVE]);
    await pasar(30_000);
    expect(screen.getByTestId('emergencia-sin-aviso').textContent).toBe(SIN_AVISO);
    expect(screen.queryByText('Avisamos a nuestro equipo.')).toBeNull();
    // Y se sigue pudiendo llamar.
    fireEvent.click(screen.getByTestId('seguridad-llamar'));
    expect(h.abrir).toHaveBeenCalledWith('tel:911');
  });

  it('«Avisamos» sale solo cuando el servidor contestó; la ubicación lleva su edad', async () => {
    h.gps.mockResolvedValue({
      coords: { latitude: 8.6, longitude: -71.6 },
      timestamp: Date.now() - 3 * 3600_000,
    });
    pedir.mockResolvedValue({ numero: '911' });
    pintar(Seguridad, { pais: 'VE' });
    await pasar(0);
    await act(async () => {
      void h.deslizar.fn();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(envios('/datos/repartidor/emergencia')[0]?.[2]).toEqual({
      lat: 8.6,
      lng: -71.6,
      edadS: 3 * 3600,
    });
    expect(screen.getByText('Avisamos a nuestro equipo.')).toBeTruthy();
    expect(screen.queryByTestId('emergencia-sin-aviso')).toBeNull();
  });
});

describe('C-EMERGENCIA-LLAMA-PRIMERO · ayuda del pedido (Driver)', () => {
  it('marca el número del país en el mismo toque y el aviso sale a la vez', async () => {
    pintar(AyudaPedido, { pais: 'PE', pedidoId: 'p1', alCerrar: () => undefined });
    fireEvent.click(screen.getByTestId('ayuda-emergencia-llamar'));
    expect(h.abrir.mock.calls).toEqual([['tel:105']]);
    expect(envios('/datos/quejas')).toHaveLength(1);
    expect(screen.queryByText(/911/)).toBeNull();
    await pasar(30_000);
    expect(screen.getByTestId('emergencia-sin-aviso').textContent).toBe(SIN_AVISO);
  });
});

describe('C-EMERGENCIA-LLAMA-PRIMERO · en viaje (Driver)', () => {
  const RUTA = '/datos/conductor/operaciones/op-1/emergencia';
  const montar = (extra: Record<string, unknown> = {}) => {
    const alCaso = vi.fn();
    const alFallar = vi.fn();
    pintar(EmergenciaViaje, {
      viajeId: 'op-1',
      pais: 'CO',
      yo: { lat: 4.6, lng: -74.1 },
      texto: 'Emergencia',
      alCaso,
      alFallar,
      ...extra,
    });
    return { alCaso, alFallar };
  };

  it('servidor y GPS colgados: el marcador se abre en el mismo toque y el aviso ya salió', async () => {
    const { alCaso, alFallar } = montar();
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    expect(h.abrir.mock.calls).toEqual([['tel:123']]);
    expect(envios(RUTA)).toEqual([['POST', RUTA, { lat: 4.6, lng: -74.1 }, CLAVE]]);
    // El número está escrito: si el marcador no se abre, la persona igual lo ve.
    expect(screen.getByTestId('viaje-emergencia').textContent).toBe('Emergencia · 123');
    // Primero el marcador, después el aviso.
    expect(h.abrir.mock.invocationCallOrder[0]).toBeLessThan(
      pedir.mock.invocationCallOrder[0] as number,
    );
    await pasar(30_000);
    expect(envios(RUTA)).toHaveLength(3);
    // Los tres intentos son la misma emergencia; otro toque es otra.
    const clave = (i: number) =>
      (envios(RUTA)[i]?.[3] as typeof CLAVE).cabeceras['idempotency-key'];
    expect(new Set([clave(0), clave(1), clave(2)]).size).toBe(1);
    expect(screen.getByTestId('emergencia-sin-aviso').textContent).toBe(SIN_AVISO);
    expect(alFallar).toHaveBeenCalledExactlyOnceWith(SIN_AVISO);
    expect(alCaso).not.toHaveBeenCalled();
    expect(h.abrir).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    expect(clave(3)).not.toBe(clave(0));
  });

  it('sin ninguna ubicación manda un cuerpo vacío, no la petición sin cuerpo', () => {
    montar({ yo: null });
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    expect(envios(RUTA)[0]?.[2]).toEqual({});
  });

  it('el caso que llega tarde (ya en la llamada) abre la pregunta «¿Estás bien?»', async () => {
    let contestar: (v: unknown) => void = () => undefined;
    pedir.mockImplementationOnce(() => new Promise((ok) => (contestar = ok)));
    const { alCaso } = montar();
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    await pasar(25_000);
    contestar({ numero: '123', panicoId: 'caso-1' });
    await pasar(0);
    expect(alCaso).toHaveBeenCalledExactlyOnceWith({ id: 'caso-1', numero: '123' });
  });
});
