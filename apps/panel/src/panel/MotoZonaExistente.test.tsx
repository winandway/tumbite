import { afterEach, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotoZonaExistente } from './MotoZonaExistente';
afterEach(() => vi.unstubAllGlobals());
const id = 'VE-NUEVABOLIVIA';
async function preparar(inicial: string, programada = false) {
  let estado = inicial;
  const cambios: string[] = [];
  vi.stubGlobal('fetch', async (url: string, op?: RequestInit) => {
    if (op?.method === 'PUT') {
      cambios.push(url);
      estado = 'disponible';
    }
    const datos = url.endsWith('/zonas')
      ? { zonas: [{ id, nombre: 'Nueva Bolivia', activa: true }] }
      : url.endsWith('/servicios')
        ? {
            servicios: [
              {
                id: 'moto',
                estado: 'disponible',
                zonas: [{ zona_id: id, estado, activo_desde: programada ? '2027-01-01' : null }],
              },
            ],
          }
        : { tarifas: [{ id: 't', servicio: 'moto', zona: id, activa: true, dePrueba: false }] };
    return new Response(JSON.stringify(datos));
  });
  render(<MotoZonaExistente idioma="es" />);
  await userEvent.type(screen.getByLabelText('Código de zona existente'), id);
  await userEvent.click(screen.getByText('Consultar zona'));
  return cambios;
}
it('solo modifica Moto después de confirmar y comprueba el resultado', async () => {
  const cambios = await preparar('proximamente');
  expect(cambios).toEqual([]);
  await userEvent.click(await screen.findByText('Confirmar apertura de Moto'));
  expect(await screen.findByRole('status')).toHaveTextContent('disponible');
  expect(cambios).toEqual(['/datos/admin/servicios/moto/zonas/' + id]);
});
it.each([
  ['disponible', false],
  ['suspendido', false],
  ['proximamente', true],
] as const)('no sobrescribe %s con programación %s', async (estado, programada) => {
  const cambios = await preparar(estado, programada);
  await screen.findByRole('status');
  expect(screen.queryByText('Confirmar apertura de Moto')).toBeNull();
  expect(cambios).toEqual([]);
});
