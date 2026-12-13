// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi } from '@tumbite/compartido';
import { RegistrosGerente } from './Registros';

const pedir = vi.fn();
vi.mock('../panel/api', () => ({ pedir: (...a: unknown[]) => pedir(...a) }));

afterEach(() => {
  cleanup();
  pedir.mockReset();
});

const cifras = (hoy: number, total: number) => ({
  hoy,
  ayer: 1,
  dias7: 4,
  dias30: 9,
  total,
  celular: 3,
});
const datos = (extra: Record<string, unknown> = {}) => ({
  alcance: 'zonas',
  zonas: [{ id: 'ZONA-1', nombre: 'Ciudad De Ejemplo' }],
  hoy: '2026-12-12',
  totales: {
    clientes: cifras(5, 40),
    conductores: { ...cifras(2, 12), aprobados: 7 },
    comercios: cifras(0, 3),
  },
  porCiudad: [],
  porDia: Array.from({ length: 30 }, (_, i) => ({
    dia: `2026-${i < 18 ? '11' : '12'}-${String(i < 18 ? i + 13 : i - 17).padStart(2, '0')}`,
    clientes: i === 29 ? 5 : 0,
    conductores: i === 29 ? 2 : 0,
    comercios: 0,
  })),
  conContacto: false,
  recientes: [
    {
      nombre: 'Persona De Ejemplo',
      papel: 'cliente',
      ciudad: 'Ciudad De Ejemplo',
      cuando: '2026-12-12 14:03:00',
      celularConfirmado: true,
    },
  ],
  ...extra,
});

/** C-PALANCAS-GERENTE: la pestaña «Registros» del panel del gerente. */
describe('C-PALANCAS-GERENTE: «Registros» del gerente', () => {
  it('pide SUS registros sin mandar ninguna ciudad y muestra hoy, ayer, siete, treinta y el total', async () => {
    pedir.mockResolvedValue(datos());
    render(<RegistrosGerente idioma="es" />);
    const clientes = await screen.findByTestId('registros-clientes');
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(pedir).toHaveBeenCalledWith('GET', '/datos/agent/signups');
    expect(clientes.textContent).toContain('5 hoy');
    expect(clientes.textContent).toContain('Últimos 7 días4');
    expect(clientes.textContent).toContain('Últimos 30 días9');
    expect(clientes.textContent).toContain('En total40');
    expect(clientes.textContent).toContain('3 de 40');
    expect(screen.getByTestId('registros-conductores').textContent).toContain('7 de 12');
    expect(
      screen.getByText(/Ciudad De Ejemplo\. Los días van con la hora de tu ciudad/),
    ).toBeTruthy();
    // Sin el permiso de contacto no hay celular ni correo en la lista.
    const lista = screen.getByTestId('registros-recientes');
    expect(lista.textContent).toContain('Persona De Ejemplo');
    expect(lista.textContent).toContain('Cliente · Celular confirmado');
    expect(lista.querySelector('.registros-contacto')).toBeNull();
  });

  it('la curva dice el día que se toca y cambia de serie', async () => {
    pedir.mockResolvedValue(datos());
    render(<RegistrosGerente idioma="es" />);
    const curva = await screen.findByTestId('registros-curva');
    const barras = curva.querySelectorAll('.registros-barras button');
    expect(barras).toHaveLength(30);
    fireEvent.click(barras[29]!);
    expect(curva.querySelector('.registros-lectura')?.textContent).toBe('12 dic: 7 registros');
    fireEvent.click(screen.getByRole('button', { name: 'Conductores' }));
    expect(curva.querySelector('.registros-lectura')?.textContent).toBe('12 dic: 2 registros');
  });

  it('con el permiso de contacto muestra celular y correo; en inglés, todo en inglés', async () => {
    pedir.mockResolvedValue(
      datos({
        conContacto: true,
        recientes: [
          {
            nombre: 'Example Person',
            papel: 'conductor',
            ciudad: 'Example City',
            cuando: '2026-12-12 14:03:00',
            celularConfirmado: false,
            telefono: '+15550100',
            correo: 'persona@ejemplo.com',
          },
        ],
      }),
    );
    render(<RegistrosGerente idioma="en" />);
    const lista = await screen.findByTestId('registros-recientes');
    expect(lista.querySelector('.registros-contacto')?.textContent).toBe(
      '+15550100 · persona@ejemplo.com',
    );
    expect(lista.textContent).toContain('Driver · Phone not confirmed');
    expect(screen.getByTestId('registros-clientes').textContent).toContain('5 today');
    expect(document.body.textContent).not.toMatch(/Últimos|Clientes|Conductores|Registros/);
  });

  it('si el servidor rechaza (permiso apagado), dice el motivo y no muestra cifras', async () => {
    pedir.mockRejectedValue(
      new ErrorApi(
        'Tu cuenta no tiene permiso para ver esta sección. Si lo necesitas, pídeselo a Divoox.',
        403,
      ),
    );
    render(<RegistrosGerente idioma="es" />);
    expect((await screen.findByRole('alert')).textContent).toContain('no tiene permiso');
    expect(screen.queryByTestId('registros-clientes')).toBeNull();
  });
});
