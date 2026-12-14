import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

/**
 * C-LLAMADO-AUTOMATICO en el panel del Gerente de Zona: cada vez que faltaron conductores en su ciudad,
 * cuántos pedidos sin conductor, a cuántos llamamos, cuántos se conectaron y cuántos se salvaron. Sin
 * llamados, la tarjeta no ocupa lugar.
 */
let respuesta: unknown = { zona: null, disparos: [] };
vi.mock('./zonaPanel', () => ({ pedir: vi.fn(async () => respuesta) }));
const { LlamadosZona, minutosDesde } = await import('./LlamadosZona');

afterEach(cleanup);

const disparo = {
  id: 'd1',
  servicio: 'carro',
  creadoEn: '2026-12-14 15:00:00',
  sinConductor: 3,
  llamados: 18,
  conectados: 4,
  salvados: 2,
};

describe('LlamadosZona', () => {
  it('dice qué faltó y a cuántos llamamos, con el resultado', async () => {
    respuesta = { zona: 'Ciudad Ejemplo', disparos: [disparo] };
    render(<LlamadosZona idioma="es" />);
    const fila = await screen.findByTestId('llamado-zona-d1');
    expect(fila.textContent).toContain('Faltan carros en Ciudad Ejemplo');
    expect(fila.textContent).toContain('3 pedidos sin conductor; llamamos a 18 conductores.');
    expect(fila.textContent).toContain('Conectados en 15 minutos: 4 · Pedidos salvados: 2');
  });

  it('en inglés, y sin nadie a quien llamar', async () => {
    respuesta = {
      zona: 'Novi',
      disparos: [{ ...disparo, servicio: 'moto', sinConductor: 1, llamados: 0 }],
    };
    render(<LlamadosZona idioma="en" />);
    const fila = await screen.findByTestId('llamado-zona-d1');
    expect(fila.textContent).toContain('More motorcycle drivers needed in Novi');
    expect(fila.textContent).toContain(
      '1 request without a driver; there were no approved offline drivers to call.',
    );
  });

  it('sin llamados no muestra nada', async () => {
    respuesta = { zona: 'Ciudad Ejemplo', disparos: [] };
    const { container } = render(<LlamadosZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe('');
  });

  it('los minutos salen de la hora de la base (UTC)', () => {
    expect(minutosDesde('2026-12-14 15:00:00', Date.parse('2026-12-14T15:07:30Z'))).toBe(7);
  });
});
