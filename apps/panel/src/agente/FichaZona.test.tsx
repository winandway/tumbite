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
it('busca sin enviar el formulario, separa clientes y abre revisión solo del conductor', async () => {
  const revisar = vi.fn();
  const persona = { nombre: 'Prueba conductor', id: 'uno', rol: 'repartidor' };
  vi.mocked(pedir)
    .mockResolvedValueOnce({
      personas: [persona, { nombre: 'Prueba cliente', id: 'dos', rol: 'cliente' }],
    })
    .mockResolvedValueOnce({
      persona,
      pedidos: [],
      luz: { puede: true, faltan: [] },
      documentos: [],
    });
  const user = userEvent.setup();
  render(<FichaZona idioma="es" alRevisar={revisar} />);
  await user.type(screen.getByRole('searchbox'), 'prueba');
  expect(await screen.findByText(/Prueba cliente/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Prueba cliente/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: /Prueba conductor/ }));
  await user.click(await screen.findByText('Revisar documentos'));
  expect(revisar).toHaveBeenCalledWith('uno');
  cleanup();
});
