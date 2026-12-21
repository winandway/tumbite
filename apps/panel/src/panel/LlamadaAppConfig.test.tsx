import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LlamadaAppConfig } from './LlamadaAppConfig';
import { PermisosContexto } from './permisosPanel';

/**
 * C-LLAMADA-APP en el panel: Configuración → «Llamada por la app», por país. Nace con Venezuela;
 * marcar o desmarcar un país manda la lista entera; sin permiso de configuración, solo se ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

function montar(puede = true) {
  const puts: unknown[] = [];
  let paises = ['VE'];
  let paisesNumero = ['VE'];
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const cuerpo = JSON.parse(String(init.body)) as {
        paises?: string[];
        paisesNumero?: string[];
      };
      puts.push(cuerpo);
      if (cuerpo.paises) paises = [...cuerpo.paises].sort();
      if (cuerpo.paisesNumero) paisesNumero = [...cuerpo.paisesNumero].sort();
    }
    return json({
      paises,
      paisesConCiudades: ['US', 'VE'],
      configurada: true,
      llamadas24h: 4,
      contestadas24h: 3,
      paisesNumero,
      alNumero24h: 2,
      alWhatsapp24h: 5,
    });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      <LlamadaAppConfig idioma="es" />
    </PermisosContexto.Provider>,
  );
  return puts;
}

describe('C-LLAMADA-APP: la llamada por la app en Configuración', () => {
  it('nace con Venezuela y encender Estados Unidos manda los dos países', async () => {
    const puts = montar();
    const ve = await screen.findByTestId('llamada-app-VE');
    const us = screen.getByTestId('llamada-app-US');
    expect(ve).toBeChecked();
    expect(us).not.toBeChecked();
    expect(screen.getByText('Últimas 24 horas: 4 llamadas, 3 contestadas')).toBeInTheDocument();
    await userEvent.click(us);
    expect(puts).toEqual([{ paises: ['VE', 'US'] }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado');
    await userEvent.click(screen.getByTestId('llamada-app-VE'));
    expect(puts[1]).toEqual({ paises: ['US'] });
  });

  it('sin permiso de configuración se ve pero no se cambia', async () => {
    montar(false);
    expect(await screen.findByTestId('llamada-app-VE')).toBeDisabled();
    expect(screen.getAllByText('Solo lo cambia quien tiene permiso de configuración.').length).toBe(
      1,
    );
  });

  it('C-LLAMADA-NUMERO: «Llamar a su número» nace con Venezuela y se apaga sin tocar la otra', async () => {
    const puts = montar();
    const ve = await screen.findByTestId('llamada-numero-VE');
    expect(ve).toBeChecked();
    expect(screen.getByTestId('llamada-numero-US')).not.toBeChecked();
    expect(
      screen.getByText('Últimas 24 horas: 2 llamadas con la línea y 5 por WhatsApp'),
    ).toBeInTheDocument();
    await userEvent.click(ve);
    expect(puts).toEqual([{ paisesNumero: [] }]);
    expect(await screen.findByTestId('llamada-app-VE')).toBeChecked();
  });
});
