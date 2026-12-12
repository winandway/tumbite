// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PalancaKyc } from './PalancaKyc';

const pedir = vi.fn();
vi.mock('./api', () => ({ pedir: (...a: unknown[]) => pedir(...a) }));

afterEach(() => {
  cleanup();
  pedir.mockReset();
});

/** C-PALANCA-KYC: la palanca del superadministrador guarda al tocarla, por persona. */
describe('C-PALANCA-KYC: la palanca «Puede verificar conductores (KYC)»', () => {
  it('la del Gerente de Zona: apagarla llama a su ruta y lo dice en palabras', async () => {
    pedir.mockResolvedValue({ puedeKyc: false });
    render(<PalancaKyc idioma="es" agenteId="ag-1" nombre="Gerente De Ejemplo" valor />);
    const casilla = screen.getByTestId('palanca-kyc-gerente') as HTMLInputElement;
    expect(casilla.checked).toBe(true);
    expect(screen.getByText('Puede verificar conductores (KYC)')).toBeTruthy();
    fireEvent.click(casilla);
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/agentes/ag-1/kyc', { puede: false }),
    );
    await waitFor(() => expect(casilla.checked).toBe(false));
    expect(screen.getByRole('status').textContent).toContain('ya no registra ni verifica');
  });

  it('la de un gerente de operaciones: nace apagada y encenderla va a SU ruta', async () => {
    pedir.mockResolvedValue({ puedeKyc: true });
    render(
      <PalancaKyc
        idioma="en"
        agenteId="ag-1"
        operadorId="op-9"
        nombre="Operations Example"
        valor={false}
        compacta
      />,
    );
    const casilla = screen.getByTestId('palanca-kyc-op-9') as HTMLInputElement;
    expect(casilla.checked).toBe(false);
    expect(casilla.getAttribute('aria-label')).toBe('Can verify drivers (KYC): Operations Example');
    fireEvent.click(casilla);
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/agentes/ag-1/operaciones/op-9/kyc', {
        puede: true,
      }),
    );
    await waitFor(() => expect(casilla.checked).toBe(true));
  });

  it('si el servidor falla, la palanca NO cambia y el error se ve', async () => {
    pedir.mockRejectedValue(new Error('No tienes permiso para esto.'));
    render(<PalancaKyc idioma="es" agenteId="ag-1" nombre="Gerente De Ejemplo" valor />);
    const casilla = screen.getByTestId('palanca-kyc-gerente') as HTMLInputElement;
    fireEvent.click(casilla);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('No tienes permiso'),
    );
    expect(casilla.checked).toBe(true);
  });
});
