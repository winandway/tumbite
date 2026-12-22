import { expect, it, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VerificacionesZona } from './VerificacionesZona';
import { pedir } from '../panel/api';
vi.mock('../panel/api', () => ({ pedir: vi.fn() }));
vi.mock('../panel/SuperKycFicha', () => ({ RevisarKyc: () => null }));
it('C-KYC-PLAZO solicita primero a quienes más esperan y conserva la lista al repetir pestaña', async () => {
  vi.mocked(pedir)
    .mockResolvedValueOnce({
      solicitudes: [{ id: 'a', nombre: 'Registro local', enviado: '2026-01-01 00:00:00' }],
    })
    .mockResolvedValueOnce({ solicitudes: [] });
  const user = userEvent.setup();
  render(<VerificacionesZona idioma="es" />);
  expect(await screen.findByText('Registro local')).toBeTruthy();
  for (const grupo of ['cuentas_nuevas', 'por_revisar'])
    expect(pedir).toHaveBeenCalledWith('GET', '/datos/admin/kyc?estado=' + grupo + '&orden=espera');
  await user.click(screen.getByRole('tab', { selected: true }));
  expect(screen.getByText('Registro local')).toBeTruthy();
  cleanup();
});
