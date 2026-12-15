import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PorHorasPanel } from './PorHorasPanel';

/**
 * C-POR-HORAS (14 dic 2026) — todos los países. El panel enciende «Por horas» por ciudad y guarda lo
 * que recibe el conductor por hora, sin pisar las reglas que no muestra.
 */
const CARRO = {
  servicio: 'carro',
  activo: true,
  moneda: 'USD',
  gananciaDia: 1200,
  gananciaNoche: 1400,
  nocheDesdeH: 22,
  nocheHastaH: 6,
  horasMax: 8,
  cortesiaMin: 5,
  avisoMin: 15,
  esperaMin: 10,
  precios: {
    dia: { conductor: 1200, cliente: 1380 },
    noche: { conductor: 1400, cliente: 1610 },
  },
};

function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    llamadas.push({
      url: u,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (u.includes('/datos/admin/viajes/por-horas?'))
      return new Response(JSON.stringify({ tarifas: [CARRO] }));
    return new Response(JSON.stringify({ tarifa: {} }));
  });
  return llamadas;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-POR-HORAS: «Por horas» en el panel', () => {
  it('muestra lo que paga el cliente y guarda la tarifa sin pisar las reglas', async () => {
    const llamadas = servidor();
    render(<PorHorasPanel idioma="es" zonas={[{ id: 'VE-MER-ELVIGIA', nombre: 'El Vigía' }]} />);
    await userEvent.selectOptions(screen.getByTestId('por-horas-zona'), 'VE-MER-ELVIGIA');
    const cliente = await screen.findByTestId('por-horas-carro-cliente');
    expect(cliente.textContent).toContain('13.80');
    expect(cliente.textContent).toContain('16.10');
    expect(screen.getByTestId('por-horas-carro-activo')).toBeChecked();
    // Moto sin fila: apagada y sin precio.
    expect(screen.getByTestId('por-horas-moto-activo')).not.toBeChecked();
    const dia = screen.getByTestId('por-horas-carro-dia');
    await userEvent.clear(dia);
    await userEvent.type(dia, '13');
    await userEvent.click(screen.getByTestId('por-horas-carro-guardar'));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.url).toContain('/datos/admin/viajes/por-horas/VE-MER-ELVIGIA/carro');
    expect(put?.cuerpo).toEqual({
      activo: true,
      gananciaDia: 1300,
      gananciaNoche: 1400,
      nocheDesdeH: 22,
      nocheHastaH: 6,
      horasMax: 8,
      cortesiaMin: 5,
      avisoMin: 15,
      esperaMin: 10,
    });
  });

  it('no guarda un monto en cero', async () => {
    const llamadas = servidor();
    render(<PorHorasPanel idioma="en" zonas={[{ id: 'VE-MER-ELVIGIA', nombre: 'El Vigía' }]} />);
    await userEvent.selectOptions(screen.getByTestId('por-horas-zona'), 'VE-MER-ELVIGIA');
    const dia = await screen.findByTestId('por-horas-carro-dia');
    await userEvent.clear(dia);
    await userEvent.type(dia, '0');
    await userEvent.click(screen.getByTestId('por-horas-carro-guardar'));
    expect(await screen.findByText('Enter an amount greater than zero.')).toBeTruthy();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });
});
