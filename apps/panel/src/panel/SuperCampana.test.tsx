import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SuperCampana, rangoDe } from './SuperCampana';

/**
 * C-CAMPANA-PANEL (1 dic 2026, Richard por Gerencia): «Campaña» muestra registros con su origen,
 * aprobados, primer viaje, regalos de bienvenida y conductores sin Gerente, con enlace a ellos.
 */
const DATOS = {
  desde: '2026-11-18',
  hasta: '2026-12-01',
  conductores: { registros: 10, meta: 6, codigo: 3, directo: 1, aprobados: 4, primerViaje: 2 },
  clientes: { registros: 5, meta: 2, codigo: 0, directo: 3, primerViaje: 1 },
  porDia: [{ dia: '2026-12-01', conductores: 10, clientes: 5, meta: 8, codigo: 3, directo: 4 }],
  porCiudad: [
    {
      zonaId: 'US-MI-EJEMPLO',
      ciudad: 'Ciudad de Ejemplo',
      pais: 'US',
      conductores: 10,
      aprobados: 4,
      primerViaje: 2,
      clientes: 5,
      clientesPrimerViaje: 1,
      meta: 8,
      codigo: 3,
      directo: 4,
      sinGerente: 7,
    },
  ],
  bienvenida: {
    clientes: { personas: 3, monto: 1500 },
    conductores: { personas: 2, monto: 1000 },
  },
  sinGerente: 7,
};

describe('C-CAMPANA-PANEL · pantalla Campaña', () => {
  afterEach(() => vi.unstubAllGlobals());
  const pedidas: string[] = [];
  const con = () => {
    pedidas.length = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      pedidas.push(String(url));
      if (String(url).includes('/datos/admin/zonas'))
        return new Response(
          JSON.stringify({
            zonas: [{ id: 'US-MI-EJEMPLO', nombre: 'Ciudad de Ejemplo', pais: 'US' }],
          }),
          { status: 200 },
        );
      return new Response(JSON.stringify(DATOS), { status: 200 });
    });
  };

  it('muestra el origen, aprobados, primer viaje, bienvenida y sin Gerente con su enlace', async () => {
    con();
    render(<SuperCampana base="/panel/super" idioma="es" />);
    const pantalla = await screen.findByTestId('campana');
    expect(await within(pantalla).findByText('Meta 6 · Código 3 · Directo 1')).toBeInTheDocument();
    expect(within(pantalla).getAllByText('4 de 10 registrados').length).toBeGreaterThan(0);
    expect(within(pantalla).getAllByText('2 de 10 registrados').length).toBeGreaterThan(0);
    expect(
      within(pantalla).getByText(/3 clientes \(\$15\.00\) · 2 conductores/),
    ).toBeInTheDocument();
    // La tarjeta «sin Gerente» y la cifra de la ciudad llevan a Repartidores filtrados «Sin equipo».
    expect(within(pantalla).getByRole('link', { name: /Conductores sin Gerente/ })).toHaveAttribute(
      'href',
      '/panel/super/drivers?equipo=sin_equipo',
    );
    expect(within(pantalla).getByRole('link', { name: '7' })).toHaveAttribute(
      'href',
      '/panel/super/drivers?equipo=sin_equipo&zona=US-MI-EJEMPLO',
    );
    expect(
      within(pantalla).getByRole('cell', { name: 'Ciudad de Ejemplo (US)' }),
    ).toBeInTheDocument();
    expect(pedidas.some((u) => u.includes('/datos/admin/campana?desde='))).toBe(true);
  });

  it('al elegir una ciudad y un período, vuelve a leer con esos filtros', async () => {
    con();
    render(<SuperCampana base="/panel/super" idioma="en" />);
    await screen.findByText('Meta 6 · Code 3 · Direct 1');
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'US-MI-EJEMPLO' } });
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '7' } });
    await screen.findByText('Meta 6 · Code 3 · Direct 1');
    const ultima = pedidas.filter((u) => u.includes('/campana')).at(-1)!;
    expect(ultima).toContain('zona=US-MI-EJEMPLO');
    expect(ultima).toContain(`desde=${rangoDe(7).desde}`);
  });

  it('el período de hoy va de hoy a hoy', () => {
    const r = rangoDe(1, new Date('2026-12-01T15:00:00Z'));
    expect(r).toEqual({ desde: '2026-12-01', hasta: '2026-12-01' });
  });
});
