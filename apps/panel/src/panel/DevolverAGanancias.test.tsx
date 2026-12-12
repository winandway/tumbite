import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DineroConductorFicha } from './DineroConductor';

/**
 * C-DEVOLVER-A-GANANCIAS (12 dic 2026): en la ficha del conductor, el equipo devuelve un traspaso de su
 * saldo a sus ganancias. El botón dice el monto, la ventana repite monto y nombre, y exige el motivo.
 */
const DINERO = { moneda: 'USD', debemosEfectivo: 0, conPromocion: 611, pasadoASaldo: 611 };
const TRASPASOS = [
  { id: 't-458', monto: 458, moneda: 'USD', fecha: '2026-12-07 13:47:22', devueltoEn: null },
  {
    id: 't-153',
    monto: 153,
    moneda: 'USD',
    fecha: '2026-12-09 18:06:01',
    devueltoEn: '2026-12-12 10:00:00',
  },
];

afterEach(() => vi.unstubAllGlobals());

describe('C-DEVOLVER-A-GANANCIAS · la ficha del conductor', () => {
  it('pide confirmar con monto y nombre, exige el motivo y manda el traspaso elegido', async () => {
    const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push({
          url: String(url),
          metodo: init?.method ?? 'GET',
          cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
        });
        const cuerpo = String(url).endsWith('/dinero')
          ? { dinero: DINERO, traspasos: TRASPASOS }
          : { monto: 458, moneda: 'USD', saldo: 597 };
        return new Response(JSON.stringify(cuerpo), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    render(<DineroConductorFicha id="c-1" idioma="es" nombre="Conductor Ejemplo" />);
    const fila = await screen.findByTestId('traspaso-t-458');
    // El ya devuelto no tiene botón: no se puede repetir.
    expect(screen.getByTestId('traspaso-t-153').querySelector('button')).toBeNull();
    expect(screen.getByTestId('traspaso-t-153').textContent).toContain('Devuelto a sus ganancias');
    // Cada texto en su renglón y la fecha entera, sin partirse (12 dic 2026, visto a 375 px).
    const textos = screen.getByTestId('traspaso-t-153').querySelectorAll('.traspaso-texto');
    expect(textos).toHaveLength(2);
    expect([...textos].map((x) => x.querySelector('.sin-cortar')?.textContent)).toEqual([
      '2026-12-09',
      '2026-12-12',
    ]);
    const boton = fila.querySelector('button')!;
    expect(boton.textContent).toMatch(/Devolver .*4[.,]58.* a sus ganancias/);
    fireEvent.click(boton);
    const ventana = await screen.findByTestId('devolver-a-ganancias');
    expect(ventana.textContent).toMatch(/4[.,]58/);
    expect(ventana.textContent).toContain('Conductor Ejemplo');
    const si = screen.getByRole('button', { name: /Sí, devolver .* a Conductor Ejemplo/ });
    // Sin motivo no sale nada.
    fireEvent.click(si);
    expect(llamadas.filter((l) => l.metodo === 'POST')).toHaveLength(0);
    expect(ventana.textContent).toContain('Escribe el motivo');
    fireEvent.change(ventana.querySelector('textarea')!, {
      target: { value: 'Excepción prometida por Richard' },
    });
    fireEvent.click(si);
    await waitFor(() => expect(llamadas.filter((l) => l.metodo === 'POST')).toHaveLength(1));
    const envio = llamadas.find((l) => l.metodo === 'POST')!;
    expect(envio.url).toContain('/datos/admin/conductores-ciudad/c-1/devolver-a-ganancias');
    expect(envio.cuerpo).toEqual({ cargaId: 't-458', motivo: 'Excepción prometida por Richard' });
    await waitFor(() => expect(screen.queryByTestId('devolver-a-ganancias')).toBeNull());
  });
});
