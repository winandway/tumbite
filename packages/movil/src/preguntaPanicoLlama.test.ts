// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi, TEXTOS_PREGUNTA_PANICO } from '@tumbite/compartido';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026, devuelto por el revisor) — todos los países · Divoox y Driver.
 * La puerta que faltaba: «Necesito ayuda» dentro de «¿Estás bien?» esperaba al servidor, y el botón de
 * llamar salía solo si contestaba. Con el servidor COLGADO y con 503 se puede llamar igual.
 */
const abrir = vi.hoisted(() =>
  vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(true)),
);
const caja =
  (tag: string) =>
  ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    createElement(tag, { 'data-testid': testID }, children);
vi.mock('react-native', () => ({ Linking: { openURL: abrir }, View: caja('div') }));
vi.mock('./Hoja', () => ({ Modal: caja('div') }));
vi.mock('./diseno', () => ({ Text: caja('span') }));
vi.mock('./ui', () => ({
  Boton: (p: { texto: string; testID?: string; cargando?: boolean; alTocar: () => void }) =>
    createElement(
      'button',
      { 'data-testid': p.testID, disabled: p.cargando, onClick: p.alTocar },
      p.texto,
    ),
}));
const { PreguntaPanico } = await import('./PreguntaPanico');

const T = TEXTOS_PREGUNTA_PANICO.es;
const colgado = () => new Promise<never>(() => undefined);
const responder = vi.fn<(r: string) => Promise<unknown>>();
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const llamar = () => screen.getByTestId<HTMLButtonElement>('panico-llamar');

describe('C-EMERGENCIA-LLAMA-PRIMERO · dentro de «¿Estás bien?»', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    abrir.mockClear();
    responder.mockReset().mockImplementation(colgado);
    render(
      createElement(PreguntaPanico, {
        idioma: 'es',
        numero: '123',
        responder,
        alCerrar: () => undefined,
      }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('«Llamar al 123» está desde el primer momento y no espera nada', () => {
    expect(llamar().textContent).toBe('Llamar al 123');
    fireEvent.click(llamar());
    expect(abrir.mock.calls).toEqual([['tel:123']]);
    expect(responder).not.toHaveBeenCalled();
  });

  it('servidor colgado: «Necesito ayuda» abre el marcador en el mismo toque y llamar sigue ahí', async () => {
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    expect(abrir.mock.calls).toEqual([['tel:123']]);
    expect(responder.mock.calls).toEqual([['ayuda']]);
    // Mientras se espera al servidor, el botón de llamar no queda ocupado.
    expect(llamar().disabled).toBe(false);
    await pasar(30_000);
    expect(screen.getByTestId('panico-falla').textContent).toBe(T.sinAviso);
    expect(screen.queryByTestId('panico-en-camino')).toBeNull();
    fireEvent.click(llamar());
    expect(abrir).toHaveBeenCalledTimes(2);
  });

  it('servidor con 503 (ningún aviso salió): lo dice y se puede llamar', async () => {
    responder.mockImplementation(() => Promise.reject(new ErrorApi('No salió ningún aviso.', 503)));
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    expect(abrir.mock.calls).toEqual([['tel:123']]);
    await pasar(10_000);
    expect(screen.getByTestId('panico-falla').textContent).toBe(T.sinAviso);
    expect(llamar().disabled).toBe(false);
    expect(screen.queryByTestId('panico-en-camino')).toBeNull();
  });

  it('si el servidor contesta, dice que el equipo va en camino y llamar sigue a la vista', async () => {
    responder.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    await pasar(0);
    expect(screen.getByTestId('panico-en-camino').textContent).toBe(T.enCamino);
    expect(llamar().textContent).toBe('Llamar al 123');
  });

  it('«Fue sin querer» no llama a nadie', async () => {
    responder.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByTestId('panico-bien'));
    await pasar(0);
    expect(abrir).not.toHaveBeenCalled();
    expect(screen.getByTestId('panico-gracias')).toBeTruthy();
  });
});
