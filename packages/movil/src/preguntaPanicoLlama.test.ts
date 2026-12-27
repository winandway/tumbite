// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, createContext, createElement } from 'react';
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
type Medible = {
  onLayout: (e: unknown) => void;
  onContentSizeChange: (ancho: number, alto: number) => void;
  onScroll: (e: unknown) => void;
};
const lista = vi.hoisted(() => ({ props: null as unknown }));
const caja =
  (tag: string) =>
  ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    createElement(tag, { 'data-testid': testID }, children);
vi.mock('react-native', () => ({
  Linking: { openURL: abrir },
  ScrollView: (p: { children?: ReactNode; testID?: string }) => {
    lista.props = p;
    return createElement('section', { 'data-testid': p.testID }, p.children);
  },
  Pressable: caja('div'),
  View: caja('div'),
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaInsetsContext: createContext(null) }));
vi.mock('./Hoja', () => ({ Modal: caja('div') }));
vi.mock('./diseno', () => ({ Text: caja('span'), Icono: () => null }));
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

  const bien = () => screen.getByTestId<HTMLButtonElement>('panico-bien');
  const veces = (r: string) => responder.mock.calls.filter((c) => c[0] === r).length;

  it('«Necesito ayuda» y «Llamar al 123» van fijos al pie; lo que crece se desplaza', async () => {
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    await pasar(30_000);
    const desplaza = screen.getByTestId('panico-desplaza');
    const pie = screen.getByTestId('panico-pie');
    for (const id of ['panico-ayuda', 'panico-llamar']) {
      expect(pie.contains(screen.getByTestId(id))).toBe(true);
      expect(desplaza.contains(screen.getByTestId(id))).toBe(false);
    }
    expect(desplaza.contains(bien())).toBe(true);
    // El error de primero, encima del título.
    expect(desplaza.firstElementChild).toBe(screen.getByTestId('panico-falla'));
    expect(desplaza.textContent).toContain(T.titulo);
  });

  it('«Fue sin querer» no espera a la ayuda colgada, y al confirmarse no salen más avisos', async () => {
    responder.mockImplementation((r) => (r === 'bien' ? Promise.resolve({ ok: true }) : colgado()));
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    expect(bien().disabled).toBe(false);
    fireEvent.click(bien());
    await pasar(0);
    expect(screen.getByTestId('panico-gracias')).toBeTruthy();
    await pasar(60_000);
    expect(veces('ayuda')).toBe(1);
  });

  it('si «Fue sin querer» falla, la ayuda pedida se sigue intentando', async () => {
    responder.mockImplementation((r) =>
      r === 'bien' ? Promise.reject(new ErrorApi('x', 503)) : colgado(),
    );
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    fireEvent.click(bien());
    await pasar(0);
    expect(screen.getByTestId('panico-falla').textContent).toBe(T.error);
    expect(bien().disabled).toBe(false);
    await pasar(25_000);
    expect(veces('ayuda')).toBeGreaterThanOrEqual(3);
  });

  it('«Fue sin querer» con el servidor colgado queda libre a los 10 segundos y lo dice', async () => {
    fireEvent.click(bien());
    expect(bien().disabled).toBe(true);
    await pasar(10_000);
    expect(bien().disabled).toBe(false);
    expect(screen.getByTestId('panico-falla').textContent).toBe(T.error);
  });

  /**
   * Un servidor de mentira que guarda la ÚLTIMA respuesta que le llega, como el de verdad. `soltar` deja
   * llegar las que estaban en camino, en el orden que se le pida.
   */
  function servidorConMemoria() {
    const s = {
      guardado: null as string | null,
      enCamino: [] as { r: string; llega: () => void }[],
    };
    let sueltas = false;
    responder.mockImplementation(
      (r) =>
        new Promise((ok) => {
          const llega = () => {
            s.guardado = r;
            ok({ ok: true });
          };
          if (sueltas) llega();
          else s.enCamino.push({ r, llega });
        }),
    );
    return {
      guardado: () => s.guardado,
      soltar: async (r: string) => {
        for (const p of s.enCamino.filter((x) => x.r === r)) p.llega();
        await pasar(0);
      },
      redBuena: () => (sueltas = true),
    };
  }

  it('la ayuda llega primero y el «bien» viejo después: la última palabra del servidor es «ayuda»', async () => {
    const s = servidorConMemoria();
    fireEvent.click(bien());
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    s.redBuena();
    await s.soltar('ayuda');
    expect(screen.getByTestId('panico-en-camino').textContent).toBe(T.enCamino);
    await s.soltar('bien');
    await pasar(1_000);
    expect(s.guardado()).toBe('ayuda');
    expect(screen.queryByTestId('panico-gracias')).toBeNull();
    expect(screen.getByTestId('panico-en-camino').textContent).toBe(T.enCamino);
  });

  it('el «bien» viejo se guardó pero su respuesta se perdió: también se manda «ayuda» otra vez', async () => {
    let guardado: string | undefined;
    let cortar: (x: unknown) => void = () => undefined;
    responder.mockImplementation((r) => {
      if (r === 'bien') return new Promise((_, mal) => (cortar = mal));
      guardado = r;
      return Promise.resolve({ ok: true });
    });
    fireEvent.click(bien());
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    await pasar(0);
    guardado = 'bien';
    cortar(new ErrorApi('', 0));
    await pasar(1_000);
    expect(guardado).toBe('ayuda');
  });

  it('si no se puede confirmar no dice «en camino», y sigue hasta que el servidor lo confirme', async () => {
    let guardado = '';
    let cae = false;
    let soltarBien: () => void = () => undefined;
    responder.mockImplementation((r) => {
      if (r === 'bien')
        return new Promise((ok) => {
          soltarBien = () => {
            guardado = 'bien';
            ok({ ok: true });
          };
        });
      if (cae) return Promise.reject(new ErrorApi('x', 503));
      guardado = r;
      return Promise.resolve({ ok: true });
    });
    fireEvent.click(bien());
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    await pasar(0);
    cae = true;
    soltarBien();
    await pasar(20_000);
    expect(guardado).toBe('bien');
    expect(screen.getByTestId('panico-en-camino').textContent).toBe(T.sinAviso);
    cae = false;
    await pasar(60_000);
    expect(guardado).toBe('ayuda');
    expect(screen.getByTestId('panico-en-camino').textContent).toBe(T.enCamino);
    // Confirmado: no se manda más.
    const van = veces('ayuda');
    await pasar(120_000);
    expect(veces('ayuda')).toBe(van);
  });

  it('un «sin querer» tocado DESPUÉS de la ayuda sigue ganando', async () => {
    const s = servidorConMemoria();
    fireEvent.click(bien());
    fireEvent.click(screen.getByTestId('panico-ayuda'));
    fireEvent.click(bien());
    s.redBuena();
    await s.soltar('ayuda');
    await s.soltar('bien');
    await pasar(60_000);
    expect(s.guardado()).toBe('bien');
    expect(screen.getByTestId('panico-gracias')).toBeTruthy();
  });

  it('en «Gracias» también se puede llamar, por si tocó el botón equivocado', async () => {
    responder.mockResolvedValue({ ok: true });
    fireEvent.click(bien());
    await pasar(0);
    expect(screen.getByTestId('panico-gracias')).toBeTruthy();
    fireEvent.click(llamar());
    expect(abrir.mock.calls).toEqual([['tel:123']]);
  });

  it('si «Fue sin querer» queda bajo el pliegue, se ve que existe; al bajar del todo se quita', () => {
    const p = () => lista.props as Medible;
    expect(screen.queryByTestId('panico-hay-mas')).toBeNull();
    act(() => {
      p().onLayout({ nativeEvent: { layout: { height: 150 } } });
      p().onContentSizeChange(300, 320);
    });
    expect(screen.getByTestId('panico-hay-mas').textContent).toBe(T.bien);
    act(() => p().onScroll({ nativeEvent: { contentOffset: { y: 170 } } }));
    expect(screen.queryByTestId('panico-hay-mas')).toBeNull();
  });
});
