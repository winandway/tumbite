import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

/**
 * C-AGENTE-OFERTA en el panel del Gerente: ve cuántos viajes esperan en su ciudad y qué hizo el
 * sistema; sin nada que mostrar la tarjeta no sale; sin red tampoco rompe el inicio.
 */
let respuesta: unknown = null;
let falla = false;
vi.mock('./zonaPanel', () => ({
  pedir: vi.fn(async () => {
    if (falla) throw new Error('sin red');
    return respuesta;
  }),
}));

const { OfertaZona } = await import('./OfertaZona');

afterEach(() => {
  cleanup();
  falla = false;
});

describe('C-AGENTE-OFERTA · panel del Gerente', () => {
  it('muestra los viajes esperando, los avisos de 24 horas y el resumen en español', async () => {
    respuesta = {
      encendido: true,
      esperando: [{ servicio: 'carro', viajes: 2, segundos: 130 }],
      avisos24h: 8,
      conectados24h: 3,
      resumen: {
        dia: '2026-12-16',
        horas: [],
        textoEs: 'Poca oferta de 8 a 9.',
        textoEn: 'Few drivers 8 to 9.',
      },
    };
    render(<OfertaZona idioma="es" />);
    expect(await screen.findByText(/2 viajes de Carro esperando conductor/)).toBeTruthy();
    expect(screen.getByTestId('oferta-zona-avisos').textContent).toContain('avisó a 8 conductores');
    expect(screen.getByTestId('oferta-zona-avisos').textContent).toContain('3 se conectaron');
    expect(screen.getByTestId('oferta-zona-resumen').textContent).toContain(
      'Poca oferta de 8 a 9.',
    );
  });

  it('en inglés usa el texto en inglés', async () => {
    respuesta = {
      encendido: true,
      esperando: [{ servicio: 'carro', viajes: 1, segundos: 50 }],
      avisos24h: 0,
      conectados24h: 0,
      resumen: { dia: '2026-12-16', horas: [], textoEs: 'es', textoEn: 'Few drivers 8 to 9.' },
    };
    render(<OfertaZona idioma="en" />);
    expect(await screen.findByText(/1 Car ride waiting for a driver/)).toBeTruthy();
    expect(screen.getByTestId('oferta-zona-resumen').textContent).toContain('Few drivers 8 to 9.');
  });

  it('sin viajes, sin avisos y sin resumen la tarjeta no sale', async () => {
    respuesta = { encendido: true, esperando: [], avisos24h: 0, conectados24h: 0, resumen: null };
    const { container } = render(<OfertaZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('[data-testid="oferta-zona"]')).toBeNull();
  });

  it('sin red no se rompe ni se inventa nada', async () => {
    falla = true;
    const { container } = render(<OfertaZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('[data-testid="oferta-zona"]')).toBeNull();
  });
});
