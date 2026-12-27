// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ReactNode, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi, TEXTOS_PREGUNTA_PANICO } from '@tumbite/compartido';
import { TEXTOS_MOTO } from './textos';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países · Divoox. «Emergencia» en el viaje y
 * «Necesito ayuda» de «¿Todo bien?», con un servidor COLGADO (no contesta nunca) y un GPS colgado: el
 * marcador se abre en el MISMO toque. Las comprobaciones van justo después del toque, sin esperar nada.
 */
const h = vi.hoisted(() => ({
  abrir: vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(true)),
  gps: vi.fn((): Promise<unknown> => new Promise(() => undefined)),
  pedir: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
}));
const caja =
  (tag: string) =>
  ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    createElement(tag, { 'data-testid': testID }, children);
vi.mock('react-native', () => ({
  Linking: { openURL: h.abrir },
  Pressable: caja('div'),
  View: caja('div'),
}));
vi.mock('expo-location', () => ({
  getLastKnownPositionAsync: h.gps,
  // Encender el GPS o pedir el permiso en plena emergencia sería otra espera: nadie lo llama.
  getCurrentPositionAsync: () => {
    throw new Error('la emergencia no enciende el GPS');
  },
}));
vi.mock('../comida/piezas', () => ({ Tarjeta: caja('div') }));
vi.mock('@tumbite/movil', () => ({
  AvisoBorrador: () => null,
  Boton: (p: { texto: string; testID?: string; alTocar: () => void }) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto),
  C: {},
  Campo: () => null,
  PreguntaPanico: (p: { numero: string }) =>
    createElement('div', { 'data-testid': 'pregunta-panico' }, p.numero),
  Text: caja('span'),
  alSalirTelefono: () => () => undefined,
  almacenTelefono: {},
  useSesion: () => ({ api: { pedir: h.pedir }, idioma: 'es', usuario: null }),
}));

const { EmergenciaViaje } = await import('./EmergenciaViaje');
const { PreguntaTodoBien } = await import('./Seguridad');

const colgado = () => new Promise<never>(() => undefined);
const CLAVE = {
  cabeceras: { 'idempotency-key': expect.stringMatching(/^e[a-z0-9]{12,}$/) as string },
};
const SIN_AVISO = TEXTOS_PREGUNTA_PANICO.es.sinAviso;
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const envios = (ruta: string) => h.pedir.mock.calls.filter((c) => c[1] === ruta);
const RUTA = '/datos/viajes/v1/emergencia';
const ALERTA = '/datos/viajes/v1/alerta';

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  h.pedir.mockReset().mockImplementation(colgado);
  h.abrir.mockClear();
  h.gps.mockReset().mockImplementation(colgado);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('C-EMERGENCIA-LLAMA-PRIMERO · «Emergencia» en el viaje (Divoox)', () => {
  const montar = (pais: string | null) =>
    render(
      createElement(EmergenciaViaje, {
        api: { pedir: h.pedir as never },
        idioma: 'es',
        viajeId: 'v1',
        pais,
        textos: { emergencia: 'Emergencia', emergenciaAyuda: 'Ayuda' },
      }),
    );

  // 27 dic 2026 (auditor de tiendas): la app abre el marcador, no llama sola, y la ubicación va solo si el
  // teléfono la tiene. El texto sale entero: sin tope de renglones ni alto fijo que lo corte.
  it.each([
    [
      'es',
      'Abre tu teléfono con el número de emergencias (toca llamar) y avisa a nuestro equipo, con tu ubicación si está disponible.',
    ],
    [
      'en',
      'Opens your phone with the emergency number (tap call) and alerts our team, with your location if available.',
    ],
  ] as const)('la ayuda bajo el botón dice lo que de verdad pasa (%s)', (idioma, ayuda) => {
    const { container } = render(
      createElement(EmergenciaViaje, {
        api: { pedir: h.pedir as never },
        idioma,
        viajeId: 'v1',
        pais: 'US',
        textos: TEXTOS_MOTO[idioma],
      }),
    );
    expect(container.textContent).toContain(ayuda);
    const pieza = readFileSync(join(__dirname, 'EmergenciaViaje.tsx'), 'utf8');
    expect(pieza).toMatch(
      /<Text style=\{\{ color: '#666B73', fontSize: 12, textAlign: 'center' \}\}>\s*\{textos\.emergenciaAyuda\}/,
    );
  });

  it.each([
    ['CO', 'tel:123'],
    ['US', 'tel:911'],
    [null, 'tel:911'],
  ])('país %s, servidor y GPS colgados: marca %s en el mismo toque', async (pais, url) => {
    montar(pais);
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    expect(h.abrir.mock.calls).toEqual([[url]]);
    expect(envios(RUTA)).toEqual([['POST', RUTA, {}, CLAVE]]);
    expect(screen.getByTestId('viaje-emergencia').textContent).toBe(`Emergencia · ${url.slice(4)}`);
    expect(h.abrir.mock.invocationCallOrder[0]).toBeLessThan(
      h.pedir.mock.invocationCallOrder[0] as number,
    );
    await pasar(30_000);
    expect(screen.getByTestId('emergencia-sin-aviso').textContent).toBe(SIN_AVISO);
    expect(screen.queryByTestId('pregunta-panico')).toBeNull();
    expect(h.abrir).toHaveBeenCalledTimes(1);
  });

  it('manda la última posición con su edad y, al llegar el caso, pregunta «¿Estás bien?»', async () => {
    h.gps.mockResolvedValue({
      coords: { latitude: 42.4, longitude: -83.4 },
      timestamp: Date.now() - 40_000,
    });
    h.pedir.mockResolvedValue({ numero: '911', panicoId: 'caso-1' });
    montar('US');
    await pasar(0);
    fireEvent.click(screen.getByTestId('viaje-emergencia'));
    expect(envios(RUTA)[0]?.[2]).toEqual({ lat: 42.4, lng: -83.4, edadS: 40 });
    await pasar(0);
    expect(screen.getByTestId('pregunta-panico').textContent).toBe('911');
    expect(screen.queryByTestId('emergencia-sin-aviso')).toBeNull();
  });
});

describe('C-EMERGENCIA-LLAMA-PRIMERO · «Necesito ayuda» de «¿Todo bien?» (Divoox)', () => {
  const montar = () => {
    const alResponder = vi.fn();
    render(createElement(PreguntaTodoBien, { viajeId: 'v1', pais: 'CO', alResponder }));
    return alResponder;
  };

  it('servidor y GPS colgados: marca en el mismo toque y, si no sale, lo dice', async () => {
    const alResponder = montar();
    fireEvent.click(screen.getByText('Necesito ayuda'));
    expect(h.abrir.mock.calls).toEqual([['tel:123']]);
    expect(envios(ALERTA)).toEqual([['POST', ALERTA, { respuesta: 'ayuda' }, CLAVE]]);
    await pasar(30_000);
    expect(screen.getByTestId('emergencia-sin-aviso').textContent).toBe(SIN_AVISO);
    expect(alResponder).not.toHaveBeenCalled();
  });

  it('si ese aviso ya estaba cerrado (404), la ayuda sale por el botón de emergencia', async () => {
    h.pedir.mockImplementation((...a) =>
      a[1] === ALERTA
        ? Promise.reject(new ErrorApi('Ese aviso ya no está abierto.', 404))
        : Promise.resolve({ numero: '123', panicoId: 'caso-1' }),
    );
    const alResponder = montar();
    fireEvent.click(screen.getByText('Necesito ayuda'));
    await pasar(0);
    expect(envios(RUTA)).toHaveLength(1);
    expect(alResponder).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('emergencia-sin-aviso')).toBeNull();
  });

  it('«Estoy bien» no llama a nadie', async () => {
    h.pedir.mockResolvedValue({ ok: true });
    const alResponder = montar();
    fireEvent.click(screen.getByText('Estoy bien'));
    await pasar(0);
    expect(h.abrir).not.toHaveBeenCalled();
    expect(alResponder).toHaveBeenCalledTimes(1);
  });
});
