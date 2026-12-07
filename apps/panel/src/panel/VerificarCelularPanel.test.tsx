import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  AjustesVerificarCelular,
  MandarEnlaceVerificar,
  SinVerificarLista,
} from './VerificarCelularPanel';

/**
 * C-CODIGO-LLEGA (6 dic 2026) — el panel del equipo: el enlace para una persona, el filtro «Celular
 * sin verificar» con su número y el envío a todos, que con el interruptor APAGADO no se puede empezar.
 */
type Llamada = { metodo: string; url: string; cuerpo?: unknown };
function servidor(estado: unknown) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if ((init?.method ?? 'GET') === 'GET')
      return new Response(JSON.stringify(estado), { status: 200 });
    return new Response(
      JSON.stringify({ ok: true, ajustes: (estado as { ajustes: unknown }).ajustes }),
      {
        status: 200,
      },
    );
  });
  return llamadas;
}
const AJUSTES = {
  encendido: false,
  porMinuto: 5,
  topeDia: 250,
  maxFallidosPct: 15,
  minMuestra: 20,
};
const base = (extra: object = {}) => ({
  sinVerificar: { cliente: 7, repartidor: 3 },
  ajustes: AJUSTES,
  tanda: null,
  registro: [],
  ...extra,
});

describe('C-CODIGO-LLEGA · el panel del equipo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('«Mandarle el enlace para verificar» llama a la ruta de esa persona y dice que salió', async () => {
    const llamadas = servidor(base());
    render(<MandarEnlaceVerificar id="cli-9" idioma="es" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mandarle el enlace para verificar' }));
    expect((await screen.findByRole('status')).textContent).toContain('le llegó por WhatsApp');
    expect(llamadas.map((l) => `${l.metodo} ${l.url}`)).toEqual([
      'POST /datos/admin/usuarios/cli-9/telefono/enlace',
    ]);
  });

  it('el filtro muestra su número y, con el interruptor apagado, no deja enviar a todos', async () => {
    const llamadas = servidor(base());
    const cambiar = vi.fn();
    render(<SinVerificarLista rol="cliente" idioma="es" activo={false} alCambiar={cambiar} />);
    const filtro = await screen.findByText('Celular sin verificar: 7');
    fireEvent.click(filtro);
    expect(cambiar).toHaveBeenCalledWith(true);
    const enviar = screen.getByTestId('enviar-todos-sin-verificar') as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    expect(screen.getByTestId('envio-todos-apagado').textContent).toContain('apagado');
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('con el interruptor encendido pide confirmación, empieza y muestra la barra y «Parar»', async () => {
    const llamadas = servidor(
      base({
        ajustes: { ...AJUSTES, encendido: true },
        tanda: {
          id: 't1',
          rol: 'cliente',
          estado: 'corriendo',
          motivo: null,
          total: 7,
          enviados: 2,
          fallidos: 0,
          omitidos: 1,
        },
        registro: [
          { id: 'u1', nombre: 'Ana', estado: 'entregado', creado_en: '2026-12-06 10:00:00' },
        ],
      }),
    );
    render(<SinVerificarLista rol="cliente" idioma="es" activo={false} alCambiar={() => {}} />);
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    expect(screen.getByText(/3 de 7/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('parar-tanda'));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url === '/datos/admin/verificar-celular/tanda/t1/parar')).toBe(
        true,
      ),
    );
  });

  it('en Configuración, el interruptor arranca apagado y se guarda con sus topes', async () => {
    const llamadas = servidor(base());
    render(<AjustesVerificarCelular idioma="es" />);
    const casilla = (await screen.findByTestId('verificar-celular-encendido')) as HTMLInputElement;
    expect(casilla.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
        url: '/datos/admin/verificar-celular/ajustes',
        cuerpo: AJUSTES,
      }),
    );
  });
});
