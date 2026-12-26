// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CuponesComida } from './CuponesComida';

/**
 * C-CUPON-COMIDA en el panel: se crea el lote con el monto en centavos y cada cupón sin usar trae
 * su ticket para WhatsApp y para correo con el código, el restaurante y cómo usarlo.
 */
const DATOS = {
  topes: { valorMaximo: 2000, porLote: 100 },
  restaurantes: [
    { id: 'r1', nombre: 'Comercio de ejemplo', ciudad: 'Ciudad de ejemplo', moneda: 'USD' },
  ],
  cupones: [
    {
      codigo: 'CABCD2345',
      lote: 'l1',
      restaurante: 'Comercio de ejemplo',
      valor: 200,
      moneda: 'USD',
      nota: '',
      venceEn: null,
      estado: 'libre',
    },
    {
      codigo: 'CWXYZ6789',
      lote: 'l1',
      restaurante: 'Comercio de ejemplo',
      valor: 200,
      moneda: 'USD',
      nota: '',
      venceEn: null,
      estado: 'usado',
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function conServidor(anulaCero = false) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      llamadas.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
      const cuerpo =
        metodo === 'POST'
          ? String(url).endsWith('/anular')
            ? { anulados: anulaCero ? 0 : 1 }
            : { restaurante: 'Comercio de ejemplo', codigos: ['CNUEVO234'] }
          : DATOS;
      return new Response(JSON.stringify(cuerpo), {
        status: metodo === 'POST' ? 201 : 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return llamadas;
}

describe('C-CUPON-COMIDA en el panel', () => {
  it('el cupón sin usar trae su ticket para WhatsApp y correo; el usado no', async () => {
    conServidor();
    render(<CuponesComida idioma="es" />);
    const filas = await screen.findAllByTestId('cupon-comida-fila');
    expect(filas).toHaveLength(2);
    const wa = filas[0]!.querySelector('a[href^="https://wa.me/"]')!;
    const texto = decodeURIComponent(wa.getAttribute('href')!.split('text=')[1]!);
    expect(texto).toContain('Tu código: CABCD2345');
    expect(texto).toContain('Comercio de ejemplo');
    // C-CUPON-COMIDA-GERENTE: el mismo tique que saca el Gerente (comida gratis, carrera al conductor).
    expect(texto).toContain('La comida es gratis');
    expect(texto).toContain('le pagas al conductor la carrera y el servicio');
    expect(texto).not.toMatch(/repartidor/i);
    expect(filas[0]!.querySelector('a[href^="mailto:"]')).not.toBeNull();
    expect(filas[1]!.querySelector('a')).toBeNull();
    expect(filas[1]!.textContent).toContain('Usado');
  });

  it('anular un cupón suelto pide confirmar antes de anular', async () => {
    const llamadas = conServidor();
    render(<CuponesComida idioma="es" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Anular' }));
    expect(llamadas.some((l) => l.url.endsWith('/anular'))).toBe(false);
    expect(screen.getByRole('alertdialog').textContent).toContain('No se puede deshacer');
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Anular' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, anular' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/anular'))?.cuerpo).toEqual({
        codigo: 'CABCD2345',
      }),
    );
  });

  it('si el cupón ya no estaba libre, no dice «anulado»: avisa que no se anuló', async () => {
    conServidor(true);
    render(<CuponesComida idioma="es" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Anular' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, anular' }));
    expect(await screen.findByText('Ese cupón ya no estaba libre: no se anuló.')).toBeTruthy();
  });

  it('crea el lote mandando el monto en centavos', async () => {
    const llamadas = conServidor();
    render(<CuponesComida idioma="es" />);
    const form = await screen.findByTestId('cupones-comida-crear');
    const boton = form.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    fireEvent.change(form.querySelector('select')!, { target: { value: 'r1' } });
    fireEvent.change(form.querySelectorAll('input')[0]!, { target: { value: '2,50' } });
    await waitFor(() => expect(boton.disabled).toBe(false));
    fireEvent.click(boton);
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'POST')).toBe(true));
    expect(llamadas.find((l) => l.metodo === 'POST')!.cuerpo).toMatchObject({
      restauranteId: 'r1',
      valor: 250,
      cantidad: 10,
    });
    expect(await screen.findByRole('status')).toBeTruthy();
  });
});
