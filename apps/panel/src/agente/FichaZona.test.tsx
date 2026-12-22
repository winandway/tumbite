import { it, expect, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FichaZona } from './FichaZona';
import { pedir } from './zonaPanel';
vi.mock('./zonaPanel', () => ({ pedir: vi.fn(), verFotoAgente: vi.fn() }));
it('muestra la pausa y el retiro por separado sin dar acceso a fotos ni decisiones', async () => {
  const persona = { nombre: 'Conductor de prueba', id: 'uno' };
  vi.mocked(pedir)
    .mockResolvedValueOnce({ personas: [persona] })
    .mockResolvedValueOnce({
      persona,
      pedidos: [{ clave: 'foto_frente', motivo: 'Repite la imagen', bloquea: true }],
      pago: { estado: 'solicitar', moneda: 'USD', minimo: 100, metodo: true },
      luz: { puede: false, faltan: [] },
      documentos: [{ clave: 'cedula', estado: 'aprobado', fotos: [] }],
    });
  const user = userEvent.setup();
  render(<FichaZona idioma="es" />);
  await user.type(screen.getByRole('searchbox'), 'prueba');
  await user.click(screen.getByText('Buscar'));
  await user.click(await screen.findByText(/Conductor de prueba/));
  expect(await screen.findByText(/Sin solicitud pendiente/)).toBeTruthy();
  expect(screen.getByText('Foto frontal del vehículo')).toBeTruthy();
  expect(screen.queryByText(/Ver original|Aprobar|Pedir corrección/)).toBeNull();
  cleanup();
});
