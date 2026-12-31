import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CarroceriaVehiculoEquipo,
  EditarVehiculoEquipo,
  FotosVehiculoEquipo,
} from './FichaVehiculoEquipo';

/**
 * C-CAMIONETA (6 dic 2026) — todos los países. En la ficha del conductor, el equipo ve la carrocería y
 * las plazas de cada carro y las corrige (por ejemplo, una camioneta que se registró como auto). El
 * servidor deja la auditoría (antes y después) y no toca la aprobación.
 */
const CARRO = {
  id: 'veh-1',
  tipo: 'carro',
  marca: 'Ford',
  modelo: 'Explorer',
  anio: 2010,
  color: 'Negro',
  placa: 'AB123CD',
  estado: 'aprobado',
  carroceria: 'auto',
  plazas: 4,
};

function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url: String(url),
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify({ carroceria: 'camioneta', plazas: 6 }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return llamadas;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-CAMIONETA · carrocería en la ficha del vehículo', () => {
  it('muestra la carrocería y las plazas, y el equipo la corrige con su motivo', async () => {
    const llamadas = servidor();
    const alCambiar = vi.fn();
    render(<CarroceriaVehiculoEquipo v={CARRO} idioma="es" alCambiar={alCambiar} />);
    expect(screen.getByTestId('carroceria-veh-1').textContent).toContain('Auto · 4 plazas');
    await userEvent.click(screen.getByRole('button', { name: 'Corregir carrocería' }));
    await userEvent.selectOptions(screen.getByLabelText('Carrocería'), 'camioneta');
    // Al elegir camioneta, las plazas pasan a las de la camioneta (la persona las puede cambiar).
    expect((screen.getByLabelText('Plazas para pasajeros') as HTMLSelectElement).value).toBe('6');
    await userEvent.type(screen.getByLabelText('Motivo'), 'Es una Explorer de tres filas');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.url).toContain('/datos/admin/vehiculos/veh-1/carroceria');
    expect(put?.cuerpo).toEqual({
      carroceria: 'camioneta',
      plazas: 6,
      motivo: 'Es una Explorer de tres filas',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('quedó guardada');
    expect(alCambiar).toHaveBeenCalled();
  });

  it('en inglés, y nada para una moto', () => {
    servidor();
    const { container } = render(
      <CarroceriaVehiculoEquipo
        v={{ ...CARRO, tipo: 'moto' }}
        idioma="en"
        alCambiar={() => undefined}
      />,
    );
    expect(container.textContent).toBe('');
    render(
      <CarroceriaVehiculoEquipo
        v={{ ...CARRO, carroceria: 'camion_350', plazas: 2 }}
        idioma="en"
        alCambiar={() => undefined}
      />,
    );
    expect(screen.getByTestId('carroceria-veh-1').textContent).toContain(
      'Stake-bed truck (350) · 2 seats',
    );
  });
});

describe('C-SCOOTER-ES-MOTO · el equipo corrige el tipo del vehículo', () => {
  it('lo manda solo cuando cambia', async () => {
    const llamadas = servidor();
    render(
      <EditarVehiculoEquipo
        v={{ ...CARRO, tipo: 'scooter' }}
        pais="VE"
        idioma="es"
        alCambiar={() => undefined}
      />,
    );
    const guardar = async () => userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Editar datos' }));
    await guardar();
    await screen.findByRole('status');
    await userEvent.click(screen.getByRole('button', { name: 'Editar datos' }));
    await userEvent.selectOptions(screen.getByLabelText('Tipo de vehículo'), 'carro');
    await guardar();
    await screen.findByRole('status');
    const cuerpos = llamadas.filter((l) => l.metodo === 'PUT').map((l) => l.cuerpo);
    expect(cuerpos).toHaveLength(2);
    expect(cuerpos[0]).not.toHaveProperty('tipo');
    expect(cuerpos[1]).toMatchObject({ tipo: 'carro' });
  });

  it('la foto del interior se puede subir en cualquier vehículo: sin ella no pasa a carro', () => {
    servidor();
    render(
      <FotosVehiculoEquipo
        v={{ ...CARRO, tipo: 'moto' }}
        documentos={[]}
        idioma="es"
        alCambiar={() => undefined}
      />,
    );
    expect(screen.getByText('Interior del vehículo')).toBeInTheDocument();
  });
});
