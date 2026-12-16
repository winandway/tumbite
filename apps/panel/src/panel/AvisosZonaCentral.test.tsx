import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

/**
 * C-AVISOS-ZONA-LOCALES y C-PENDIENTE-UNA-FUENTE en el Resumen del superadmin: solo lo que la zona no
 * resolvió, una línea por ciudad, y el atajo a «Comercios» cuando subió un negocio por aprobar.
 */
let respuesta: unknown = null;
vi.mock('./api', () => ({ pedir: vi.fn(async () => respuesta) }));
const { AvisosZonaCentral } = await import('./AvisosZonaCentral');

afterEach(cleanup);

describe('AvisosZonaCentral', () => {
  it('dice cuántos negocios esperan en la ciudad y lleva a Comercios con la ruta del panel', async () => {
    respuesta = {
      escalados: [
        {
          zonaId: 'VE-EJ',
          zonaNombre: 'Ciudad Ejemplo',
          tipo: 'comercio_por_aprobar',
          cuantos: 2,
          horas: 30,
          motivo: 'sin_atender',
        },
      ],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="es" base="/panel/secreto" />);
    expect((await screen.findByTestId('avisos-zona-central')).textContent).toContain(
      'Ciudad Ejemplo: 2 negocios nuevos esperando su aprobación (nadie de la zona lo resolvió en 30 horas).',
    );
    expect(screen.getByTestId('avisos-zona-comercios').getAttribute('href')).toBe(
      '/panel/secreto/restaurants',
    );
    expect(screen.getByText('Ir a Zonas').getAttribute('href')).toBe('/panel/secreto/zones');
  });

  it('en inglés; sin comercios no sale el atajo', async () => {
    respuesta = {
      escalados: [
        {
          zonaId: 'US-EJ',
          zonaNombre: 'Sample City',
          tipo: 'grupo_sin_cargar',
          horas: 80,
          motivo: 'sin_atender',
        },
      ],
      enManosLocales: 1,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="en" />);
    expect((await screen.findByTestId('avisos-zona-central')).textContent).toContain(
      'Sample City: no WhatsApp group (no one in the zone solved it in 80 hours).',
    );
    expect(screen.queryByTestId('avisos-zona-comercios')).toBeNull();
  });

  it('C-SIN-AVISO-PANICO-SIN-RESPONSABLE: «sin contacto de pánico» nunca sale en el Resumen', async () => {
    respuesta = {
      escalados: [
        {
          zonaId: 'VE-EJ',
          zonaNombre: 'Ciudad Ejemplo',
          tipo: 'panico_sin_responsable',
          horas: 30,
          motivo: 'sin_atender',
        },
      ],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    const { container } = render(<AvisosZonaCentral idioma="es" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('avisos-zona-central')).toBeNull();
    expect(container.textContent).toBe('');
  });
});
