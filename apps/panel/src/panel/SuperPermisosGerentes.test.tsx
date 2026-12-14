// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISOS_GERENTE_CONSTRUIDOS } from '@tumbite/compartido';
import { SuperPermisosGerentes } from './SuperPermisosGerentes';

const pedir = vi.fn();
vi.mock('./api', () => ({ pedir: (...a: unknown[]) => pedir(...a) }));

afterEach(() => {
  cleanup();
  pedir.mockReset();
});

const persona = (extra: Record<string, unknown>) => ({
  tipo: 'gerente',
  id: 'ag-1',
  agenteId: 'ag-1',
  nombre: 'Gerente De Ejemplo',
  esGerenteDeZona: true,
  gerente: null,
  estado: 'activo',
  otrasCiudades: [],
  permisos: { kyc: true, 'registros.ver': false, 'registros.contacto': false },
  alcances: { 'registros.ver': 'zonas' },
  ...extra,
});
const lista = (registros = false) => ({
  permisos: PERMISOS_GERENTE_CONSTRUIDOS,
  ciudades: [
    {
      zonaId: 'ZONA-1',
      ciudad: 'Ciudad De Ejemplo',
      pais: 'VE',
      personas: [
        persona({
          permisos: { kyc: true, 'registros.ver': registros, 'registros.contacto': false },
        }),
        persona({
          tipo: 'operaciones',
          id: 'op-9',
          nombre: 'Operaciones De Ejemplo',
          esGerenteDeZona: false,
          gerente: 'Gerente De Ejemplo',
          permisos: { kyc: false, 'registros.ver': false, 'registros.contacto': false },
        }),
      ],
    },
  ],
});

/** C-PALANCAS-GERENTE: la pantalla «Permisos de gerentes» del superadministrador. */
describe('C-PALANCAS-GERENTE: «Permisos de gerentes»', () => {
  it('muestra a cada persona por ciudad y papel, con un interruptor por permiso y su estado en palabras', async () => {
    pedir.mockResolvedValue(lista());
    render(<SuperPermisosGerentes idioma="es" />);
    await screen.findByText('Ciudad De Ejemplo (VE)');
    expect(screen.getByText('Gerente de Zona')).toBeTruthy();
    expect(screen.getByText('Gerente de operaciones')).toBeTruthy();
    expect(screen.getByText('Equipo de Gerente De Ejemplo')).toBeTruthy();
    // El KYC vive aquí con sus valores: el Gerente encendido, el de operaciones apagado.
    const kycG = screen.getByTestId('palanca-ag-1-kyc');
    const kycO = screen.getByTestId('palanca-op-9-kyc');
    expect(kycG.getAttribute('aria-checked')).toBe('true');
    expect(kycG.textContent).toContain('Encendido');
    expect(kycO.getAttribute('aria-checked')).toBe('false');
    expect(kycO.textContent).toContain('Apagado');
    // Lo nuevo nace apagado.
    for (const id of ['ag-1', 'op-9'])
      for (const p of ['registros.ver', 'registros.contacto'])
        expect(screen.getByTestId(`palanca-${id}-${p}`).getAttribute('aria-checked')).toBe('false');
    // Sin botones de borrar a la vista.
    expect(screen.queryByText(/borrar|eliminar|quitar/i)).toBeNull();
  });

  it('tocar un interruptor guarda ESE permiso de ESA persona y lo dice en palabras', async () => {
    pedir
      .mockResolvedValueOnce(lista())
      .mockResolvedValueOnce({ activo: true })
      .mockResolvedValue(lista(true));
    render(<SuperPermisosGerentes idioma="es" />);
    fireEvent.click(await screen.findByTestId('palanca-ag-1-registros.ver'));
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/permisos-gerentes', {
        tipo: 'gerente',
        id: 'ag-1',
        permiso: 'registros.ver',
        activo: true,
      }),
    );
    expect((await screen.findByRole('status')).textContent).toContain(
      '«Ver registros de su ciudad» quedó encendido para Gerente De Ejemplo.',
    );
    expect(screen.getByTestId('palanca-ag-1-registros.ver').getAttribute('aria-checked')).toBe(
      'true',
    );
    // Encendido aparece «Qué ciudades ve», que nace en «Solo sus ciudades».
    expect((screen.getByTestId('alcance-ag-1-registros.ver') as HTMLSelectElement).value).toBe(
      'zonas',
    );
  });

  it('para toda una ciudad pide confirmación antes de guardar', async () => {
    pedir
      .mockResolvedValueOnce(lista())
      .mockResolvedValueOnce({ cambiados: 2 })
      .mockResolvedValue(lista(true));
    render(<SuperPermisosGerentes idioma="en" />);
    await screen.findByText('Manager permissions');
    fireEvent.change(screen.getByTestId('varios-permiso'), { target: { value: 'registros.ver' } });
    fireEvent.change(screen.getByTestId('varios-quienes'), { target: { value: 'zona:ZONA-1' } });
    fireEvent.click(screen.getByText('Turn on'));
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'Everyone in Ciudad De Ejemplo (VE)',
    );
    fireEvent.click(screen.getByTestId('varios-confirmar'));
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/permisos-gerentes/todos', {
        permiso: 'registros.ver',
        activo: true,
        zonaId: 'ZONA-1',
      }),
    );
    expect((await screen.findByText('Done: 2 people changed.')).getAttribute('role')).toBe(
      'status',
    );
  });

  it('C-DELEGAR-GERENTE: bajo una herramienta encendida del Gerente, «Puede pasarla a su equipo» bloquea o permite', async () => {
    pedir
      .mockResolvedValueOnce(lista())
      .mockResolvedValueOnce({ bloqueado: true })
      .mockResolvedValue({
        ...lista(),
        ciudades: lista().ciudades.map((c) => ({
          ...c,
          personas: c.personas.map((x) => (x.id === 'ag-1' ? { ...x, sinDelegar: ['kyc'] } : x)),
        })),
      });
    render(<SuperPermisosGerentes idioma="es" />);
    const casilla = (await screen.findByTestId('delegar-ag-1-kyc')) as HTMLInputElement;
    expect(casilla.checked).toBe(true);
    // Solo en el Gerente y solo con la herramienta encendida.
    expect(screen.queryByTestId('delegar-op-9-kyc')).toBeNull();
    expect(screen.queryByTestId('delegar-ag-1-registros.ver')).toBeNull();
    fireEvent.click(casilla);
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('PUT', '/datos/admin/permisos-gerentes/bloqueo', {
        agenteId: 'ag-1',
        permiso: 'kyc',
        bloqueado: true,
      }),
    );
    expect((await screen.findByRole('status')).textContent).toContain(
      'Gerente De Ejemplo ya no puede pasar',
    );
    expect((screen.getByTestId('delegar-ag-1-kyc') as HTMLInputElement).checked).toBe(false);
  });
});
