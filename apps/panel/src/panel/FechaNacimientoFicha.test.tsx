// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FechaNacimientoFicha } from './FechaNacimientoFicha';

/**
 * C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard) — todos los países. Una fecha guardada que
 * no coincide con la que se leyó en la cédula se marca en la ficha y se corrige con un toque, sin teclear.
 */
const pedir = vi.fn(async () => ({ fechaNacimiento: '1990-04-12' }));
vi.mock('./api', () => ({ pedir: (...a: unknown[]) => pedir(...(a as [])) }));
afterEach(() => {
  cleanup();
  pedir.mockClear();
});

describe('C-LECTURA-SIN-CASILLA: la fecha que no coincide con el documento', () => {
  const datos = { nacimiento: '1990-04-12', confianzaNacimiento: 96, estado: 'propuesta' };

  it('la marca y ofrece «Usar la fecha leída», que corrige sin teclear', async () => {
    const alGuardar = vi.fn();
    render(
      <FechaNacimientoFicha
        id="c1"
        fecha="1990-04-21"
        datos={datos}
        idioma="es"
        alGuardar={alGuardar}
      />,
    );
    expect(screen.getByTestId('fecha-no-coincide').textContent).toContain('1990-04-12');
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByTestId('corregir-fecha'));
    await waitFor(() => expect(alGuardar).toHaveBeenCalled());
    expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/conductores/c1/fecha-nacimiento', {
      corregirConLeida: true,
    });
  });

  it('si coincide, no marca nada; en inglés dice lo mismo', () => {
    const { unmount } = render(
      <FechaNacimientoFicha
        id="c1"
        fecha="1990-04-12"
        datos={datos}
        idioma="es"
        alGuardar={() => {}}
      />,
    );
    expect(screen.queryByTestId('fecha-no-coincide')).toBeNull();
    unmount();
    render(
      <FechaNacimientoFicha
        id="c1"
        fecha="1990-04-21"
        datos={datos}
        idioma="en"
        alGuardar={() => {}}
      />,
    );
    expect(screen.getByTestId('fecha-no-coincide').textContent).toContain('Doesn’t match their ID');
    expect(screen.getByTestId('corregir-fecha').textContent).toBe('Use the date read');
  });
});
