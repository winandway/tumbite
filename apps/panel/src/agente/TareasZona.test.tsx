import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * C-AVISOS-ZONA-LOCALES en el panel del Gerente: la tarea de la zona sale arriba con su casilla de
 * consentimiento; sin marcarla no se manda nada; el Gerente de Zona ve el reporte con quién lo tiene.
 */
const envios: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
let respuesta: Record<string, unknown> = {};
vi.mock('./zonaPanel', () => ({
  pedir: vi.fn(async (metodo: string, ruta: string, cuerpo?: unknown) => {
    envios.push({ metodo, ruta, cuerpo });
    if (metodo === 'POST')
      return {
        ...respuesta,
        tareas: [],
        contactoPanico: { nombre: 'Ana E.', esMio: true },
      };
    return respuesta;
  }),
}));

const { TareasZona } = await import('./TareasZona');
const ZONA = { id: 'VE-EJ', nombre: 'Ciudad Ejemplo' };

afterEach(() => {
  cleanup();
  envios.length = 0;
});

describe('C-AVISOS-ZONA-LOCALES · panel del Gerente', () => {
  it('el Gerente de Operaciones ve la tarea, debe marcar la casilla y queda como contacto', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [{ tipo: 'panico_sin_responsable', horas: 3 }],
      reporte: null,
      contactoPanico: null,
      miNumeroFinal: '0011',
    };
    render(<TareasZona idioma="es" />);
    expect(await screen.findByText(/Ciudad Ejemplo no tiene contacto de pánico/)).toBeTruthy();
    expect(screen.getByText(/termina en 0011/)).toBeTruthy();
    await userEvent.click(screen.getByTestId('tarea-zona-ser-yo'));
    expect(screen.getByRole('alert').textContent).toBe('Marca la casilla para aceptar.');
    expect(envios.filter((e) => e.metodo === 'POST')).toEqual([]);
    await userEvent.click(screen.getByTestId('tarea-zona-acepto'));
    await userEvent.click(screen.getByTestId('tarea-zona-ser-yo'));
    expect(envios.at(-1)).toEqual({
      metodo: 'POST',
      ruta: '/datos/agent/zone-tasks/panic-contact',
      cuerpo: { acepto: true },
    });
    expect(await screen.findByTestId('contacto-zona-mio')).toBeTruthy();
  });

  it('el Gerente de Zona ve el reporte: qué falta y quién lo tiene', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [],
      reporte: [{ tipo: 'panico_sin_responsable', horas: 2, aCargo: ['Ana E.', 'Luis G.'] }],
      contactoPanico: null,
      miNumeroFinal: '0022',
    };
    render(<TareasZona idioma="en" />);
    const r = await screen.findByTestId('reporte-zona');
    expect(r.textContent).toContain('Panic contact missing');
    expect(r.textContent).toContain('Assigned to: Ana E., Luis G.');
    expect(r.textContent).not.toContain('..');
  });

  it('sin nada pendiente no sale nada', async () => {
    respuesta = {
      zona: ZONA,
      plazoHoras: 24,
      tareas: [],
      reporte: [],
      contactoPanico: null,
      miNumeroFinal: '',
    };
    const { container } = render(<TareasZona idioma="es" />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe('');
  });
});
