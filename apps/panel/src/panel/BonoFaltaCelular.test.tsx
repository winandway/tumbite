import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { partesBono } from '@tumbite/compartido';
import { ClientesNuevos } from './ClientesNuevos';
import { CLIENTES_NUEVOS_EJEMPLO } from './clientesNuevosEjemplo';
import { ReenviarCodigoCelular } from './ReenviarCodigoCelular';

/**
 * C-BONO-FALTA-CELULAR (2 dic 2026, Richard por Gerencia): junto al saldo en cero, «Bono de 5 USD
 * pendiente: falta confirmar su celular», el botón de Soporte para reenviarle el código y, en el
 * tablero, «Sin celular confirmado: N» que lleva a esa lista.
 */
describe('C-BONO-FALTA-CELULAR en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('el bono dice por qué está pendiente, con las palabras pedidas', () => {
    const b = { estado: 'pendiente', motivo: 'falta_celular', monto: 500, moneda: 'USD' } as const;
    expect(partesBono(b, 'es').cabeza).toBe('Bono de 5 USD pendiente: falta confirmar su celular');
    expect(partesBono(b, 'en').cabeza).toBe('5 USD bonus pending: phone not confirmed yet');
  });

  it('el tablero cuenta a los que no confirmaron y al tocarlo deja solo a esos', () => {
    render(<ClientesNuevos base="/panel/x" idioma="es" datosFijos={CLIENTES_NUEVOS_EJEMPLO} />);
    const boton = screen.getByTestId('clientes-sin-celular');
    expect(boton.textContent).toContain('Sin celular confirmado: 1');
    expect(screen.getAllByTestId('cliente-nuevo')).toHaveLength(3);
    fireEvent.click(boton);
    const filas = screen.getAllByTestId('cliente-nuevo');
    expect(filas).toHaveLength(1);
    expect(filas[0]?.textContent).toContain('Bono de 5 USD pendiente: falta confirmar su celular');
    expect(within(filas[0]!).getByTestId('reenviar-codigo').textContent).toContain(
      'Reenviarle el código de confirmación por WhatsApp',
    );
    expect(screen.getByText('Sin celular confirmado (últimos 30 días)')).toBeTruthy();
  });

  it('el botón solo manda el código y dice a qué celular salió', async () => {
    const llamadas: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? 'GET'} ${String(url)}`);
      return new Response(JSON.stringify({ ok: true, canal: 'whatsapp', ultimos: '1234' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    render(<ReenviarCodigoCelular id="cli-2" idioma="es" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Código enviado por WhatsApp al celular que termina en 1234',
      ),
    );
    expect(llamadas).toEqual(['POST /datos/admin/usuarios/cli-2/telefono/codigo']);
  });
});
