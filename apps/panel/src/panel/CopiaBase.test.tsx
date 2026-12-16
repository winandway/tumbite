// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CopiaBase } from './CopiaBase';

const pedir = vi.fn();
vi.mock('./api', () => ({ pedir: (...a: unknown[]) => pedir(...a) }));
vi.mock('./permisosPanel', () => ({ usePermisos: () => ({ puedeVer: () => true }) }));

afterEach(() => {
  cleanup();
  pedir.mockReset();
});

const resumen = (cambios: Record<string, unknown> = {}) => ({
  porReloj: true,
  horaUtc: 8,
  horasMaximas: 25,
  estado: 'ok',
  ultima: {
    dia: '2026-12-17',
    empezada: '2026-12-17T08:00:30.000Z',
    terminada: '2026-12-17T08:05:10.000Z',
    tablas: 480,
    filas: 12345,
    origen: 'reloj',
  },
  enCurso: null,
  ...cambios,
});

/** C-COPIA-A-SU-HORA (F0-9): la tarjeta «Copia de la base» de Configuración. */
describe('C-COPIA-A-SU-HORA: la tarjeta «Copia de la base»', () => {
  it('dice si está al día, la última copia completa y quién la hizo, en palabras', async () => {
    pedir.mockResolvedValue(resumen());
    render(<CopiaBase idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('copia-base-estado').textContent).toBe('Al día'));
    const ultima = screen.getByTestId('copia-base-ultima').textContent ?? '';
    expect(ultima).toContain('480 tablas');
    expect(ultima).toContain('12.345 filas');
    expect(ultima).toContain('La hizo el reloj');
    expect(pedir).toHaveBeenCalledWith('GET', '/datos/admin/copia-base');
  });

  it('en rojo dice cuántas horas como máximo y nunca un código crudo', async () => {
    pedir.mockResolvedValue(resumen({ estado: 'error' }));
    render(<CopiaBase idioma="en" />);
    await waitFor(() =>
      expect(screen.getByTestId('copia-base-estado').textContent).toBe(
        'Late: more than 25 hours without a full copy',
      ),
    );
    expect(screen.getByTestId('copia-base').textContent).not.toMatch(
      /respaldo_copia|respaldo_por_reloj|_copia\.json|a_pedido|en_curso/,
    );
  });

  it('apagar el interruptor llama a su ruta y lo dice en palabras', async () => {
    pedir.mockResolvedValueOnce(resumen()).mockResolvedValueOnce(resumen({ porReloj: false }));
    render(<CopiaBase idioma="es" />);
    const casilla = (await screen.findByTestId('copia-base-interruptor')) as HTMLInputElement;
    expect(casilla.checked).toBe(true);
    fireEvent.click(casilla);
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/copia-base', { porReloj: false }),
    );
    await waitFor(() => expect(casilla.checked).toBe(false));
    expect(screen.getByRole('status').textContent).toBe(
      'Apagado. La copia queda solo con el reloj de GitHub.',
    );
  });

  it('si el servidor falla, el interruptor NO cambia y el error se ve', async () => {
    pedir
      .mockResolvedValueOnce(resumen())
      .mockRejectedValueOnce(new Error('No tienes permiso para esto.'));
    render(<CopiaBase idioma="es" />);
    const casilla = (await screen.findByTestId('copia-base-interruptor')) as HTMLInputElement;
    fireEvent.click(casilla);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No se pudo'));
    expect(casilla.checked).toBe(true);
  });

  it('si no se puede leer el estado, lo dice (no queda en blanco)', async () => {
    pedir.mockRejectedValue(new Error('caído'));
    render(<CopiaBase idioma="es" />);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'No se pudo leer el estado de la copia. Recarga la página.',
      ),
    );
  });
});
