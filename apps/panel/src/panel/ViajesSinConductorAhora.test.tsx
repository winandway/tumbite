import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

/**
 * C-ASISTENTE-BUSQUEDA · «Viajes sin conductor ahora» en «En vivo»: cada viaje con su motivo en
 * palabras, los aprobados desconectados y lo que se le dijo al pasajero. Sin viajes, no ocupa lugar.
 */
let respuesta: unknown = { viajes: [] };
vi.mock('./api', () => ({ pedir: vi.fn(async () => respuesta) }));
const { ViajesSinConductorAhora } = await import('./ViajesSinConductorAhora');

afterEach(cleanup);

const viaje = {
  id: 'op-ejemplo-1',
  zona: 'Ciudad Ejemplo',
  servicio: 'carro',
  segundos: 380,
  motivo: 'todos_rechazaron',
  conectados: 1,
  libres: 1,
  rechazaron: 1,
  ignoraron: 0,
  kmCercano: 1.2,
  desconectados: 6,
  avisados: 5,
  otroCerca: 'moto',
  mensaje: 'No hay carros libres cerca ahora.',
};

describe('ViajesSinConductorAhora', () => {
  it('dice el motivo del caso real: el único carro conectado lo rechazó', async () => {
    respuesta = { viajes: [viaje] };
    render(<ViajesSinConductorAhora idioma="es" />);
    const fila = await screen.findByTestId('sin-conductor-op-ejemplo-1');
    expect(fila.textContent).toContain('El único carro conectado lo rechazó');
    expect(fila.textContent).toContain('buscando hace 6 min');
    expect(fila.textContent).toContain('6 carros aprobados desconectados · avisados: 5');
    expect(fila.textContent).toContain('Hay motos libres cerca');
    expect(fila.textContent).toContain('No hay carros libres cerca ahora.');
  });

  it('en inglés, y sin carros conectados', async () => {
    respuesta = {
      viajes: [
        { ...viaje, motivo: 'sin_conectados', conectados: 0, otroCerca: null, mensaje: null },
      ],
    };
    render(<ViajesSinConductorAhora idioma="en" />);
    expect((await screen.findByTestId('sin-conductor-op-ejemplo-1')).textContent).toContain(
      'No cars online',
    );
    expect(screen.getByText('Trips without a driver right now')).toBeTruthy();
  });

  it('sin viajes esperando no muestra nada', async () => {
    respuesta = { viajes: [] };
    const { container } = render(<ViajesSinConductorAhora idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe('');
  });
});
