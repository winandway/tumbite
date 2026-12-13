import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CerrarViajeSinEmpezar } from './CerrarViajeSinEmpezar';
import { CuentasTrabadas } from './CuentasTrabadas';

/**
 * C-ESPERA-CON-TOPE (12 dic 2026, orden de Richard por Gerencia) — todos los países. Al cerrar un
 * viaje que no empezó, el equipo dice qué pasó: «no se hizo» o «sí se hizo». Antes la caja decía
 * «hazlo solo si el viaje no se hizo» y no había salida para el viaje hecho sin poder iniciarse.
 */
afterEach(() => vi.unstubAllGlobals());

describe('C-ESPERA-CON-TOPE: el cierre pregunta qué pasó con el viaje', () => {
  it('ofrece «no se hizo» y «sí se hizo», y nada sale hasta elegir', () => {
    const enviar = vi.fn();
    render(<CerrarViajeSinEmpezar idioma="es" enviar={enviar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el viaje trabado' }));
    expect(screen.getByTestId('cerrar-viaje-caja')).toHaveTextContent(
      /no se cobra ni se paga nada de forma automática/,
    );
    expect(enviar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(enviar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el viaje trabado' }));
    fireEvent.click(screen.getByRole('button', { name: 'El viaje sí se hizo' }));
    expect(enviar).toHaveBeenCalledWith(true);
  });

  it('en inglés, con sus dos opciones', () => {
    const enviar = vi.fn();
    render(<CerrarViajeSinEmpezar idioma="en" enviar={enviar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close the stuck trip' }));
    fireEvent.click(screen.getByRole('button', { name: 'The trip didn’t happen' }));
    expect(enviar).toHaveBeenCalledWith(false);
  });

  it('en Cuentas trabadas manda al servidor lo que se eligió', async () => {
    const cuerpos: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).endsWith('/trabada/cerrar-viaje'))
        cuerpos.push(JSON.parse(String(init.body ?? 'null')));
      const cuerpo =
        init?.method === 'POST'
          ? { ok: true, motivos: [] }
          : {
              cuentas: [
                {
                  conductorId: '2',
                  nombre: 'Conductor 2',
                  codigo: 'XX-AAA-000002',
                  zonaId: 'XX-ZONA',
                  zona: 'Ciudad Ejemplo',
                  conectado: false,
                  motivos: [
                    { motivo: 'viaje_trabado', desde: '2026-12-08 13:00:00', referencia: 'op-1' },
                  ],
                  desde: '2026-12-08 13:00:00',
                },
              ],
              destrabadas: [],
              ajustes: { avisos: true, desconectar: true, ofertasSeguidas: 3 },
            };
      return new Response(JSON.stringify(cuerpo), { status: 200 });
    });
    render(<CuentasTrabadas base="/panel/super" idioma="es" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar el viaje trabado' }));
    fireEvent.click(screen.getByRole('button', { name: 'El viaje sí se hizo' }));
    await waitFor(() => expect(cuerpos).toEqual([{ hecho: true }]));
  });
});
