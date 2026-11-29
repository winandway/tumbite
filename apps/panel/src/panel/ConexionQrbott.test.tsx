import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConexionQrbott } from './ConexionQrbott';

/**
 * C-QRBOTT-SYNC (29 nov 2026, Richard; caso Villa Recarga). «Conectar QRBott» en el perfil de la
 * tienda: sin tienda pide el tipo; la llave se muestra una sola vez con los pasos para pegarla en
 * QRBott. Comprobado en ROJO: sin mandar el tipo, el servidor no podía crear la tienda.
 */
const ID = 'negocio-1';
function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  let conectado = false;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    llamadas.push({ url, metodo, cuerpo });
    if (metodo === 'POST' && url.endsWith('/conexiones/qrbott')) {
      conectado = true;
      return new Response(JSON.stringify({ llave: 'dvx_socio_EJEMPLO01' }), { status: 201 });
    }
    return new Response(
      JSON.stringify({
        tieneTienda: conectado,
        tipo: conectado ? 'tienda' : null,
        tiposTienda: ['mercado', 'farmacia', 'tienda'],
        qrbott: conectado
          ? {
              estado: 'esperando',
              prefijo: 'dvx_socio_EJE',
              productos: 0,
              ultimaSyncEn: null,
              ultimoError: '',
              desde: '2026-11-29',
            }
          : null,
        pagoMovil: null,
        pais: 'VE',
      }),
      { status: 200 },
    );
  });
  return llamadas;
}
afterEach(() => vi.unstubAllGlobals());

describe('C-QRBOTT-SYNC: Conectar QRBott', () => {
  it('sin tienda pide el tipo, muestra la llave una vez con sus pasos y el estado queda «Esperando»', async () => {
    const llamadas = servidor();
    render(<ConexionQrbott id={ID} idioma="es" />);
    const boton = await screen.findByTestId('conectar-qrbott');
    expect(boton).toBeDisabled();
    await userEvent.selectOptions(screen.getByTestId('conexion-tipo'), 'tienda');
    await userEvent.click(boton);
    expect(await screen.findByTestId('conexion-llave')).toHaveTextContent('dvx_socio_EJEMPLO01');
    expect(screen.getByText('Pega la llave y toca Conectar.')).toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({ tipo: 'tienda' });
    await waitFor(() => expect(screen.getByText('Esperando a QRBott')).toBeInTheDocument());
    expect(screen.getByTestId('conexion-pago-movil')).toHaveTextContent(
      'todavía no escribe su cuenta de pago móvil',
    );
  });
});
