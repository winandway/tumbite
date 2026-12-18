import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgenteOfertaConfig } from './AgenteOfertaConfig';
import { PermisosContexto } from './permisosPanel';

/**
 * C-AGENTE-OFERTA en el panel: Configuración → «Agente de oferta». Nace encendido en Venezuela; apagar
 * UNA ciudad no apaga las demás de su país; sin permiso de configuración, solo se ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

const AJUSTES = {
  encendido: true,
  paises: ['VE'],
  zonasEncendidas: [] as string[],
  zonasApagadas: [] as string[],
  minViajes: 2,
  porPersonaDia: 3,
  minutosEntreAvisos: 120,
  extrasPorZonaDia: 30,
};

function montar(puede = true) {
  const puts: Record<string, unknown>[] = [];
  let ajustes = { ...AJUSTES };
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const cuerpo = JSON.parse(String(init.body)) as typeof AJUSTES;
      puts.push(cuerpo);
      ajustes = cuerpo;
    }
    return json({
      ajustes,
      resumen: { hoy: 5, hoyConectados: 2, semana: 40, semanaConectados: 9, escalados: 3 },
      zonas: [
        { id: 'VE-GUAYANA', nombre: 'Guayana', pais: 'VE' },
        { id: 'VE-VALENCIA', nombre: 'Valencia', pais: 'VE' },
        { id: 'US-FL-MIAMI', nombre: 'Miami', pais: 'US' },
      ],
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
      <AgenteOfertaConfig idioma="es" />
    </PermisosContexto.Provider>,
  );
  return puts;
}

describe('C-AGENTE-OFERTA: el agente de oferta en Configuración', () => {
  it('nace encendido en Venezuela y Miami queda apagada', async () => {
    montar();
    expect(await screen.findByTestId('agente-oferta-ciudad-VE-GUAYANA')).toBeChecked();
    expect(screen.getByTestId('agente-oferta-ciudad-VE-VALENCIA')).toBeChecked();
    expect(screen.getByTestId('agente-oferta-ciudad-US-FL-MIAMI')).not.toBeChecked();
    expect(screen.getByText(/Últimos 7 días: 40 avisos, 9 se conectaron después/)).toBeTruthy();
  });

  it('apagar una ciudad no apaga las demás de su país', async () => {
    const puts = montar();
    await userEvent.click(await screen.findByTestId('agente-oferta-ciudad-VE-GUAYANA'));
    expect(puts[0]).toMatchObject({ paises: ['VE'], zonasApagadas: ['VE-GUAYANA'] });
    expect(await screen.findByTestId('agente-oferta-ciudad-VE-GUAYANA')).not.toBeChecked();
    expect(screen.getByTestId('agente-oferta-ciudad-VE-VALENCIA')).toBeChecked();
  });

  it('el interruptor general apaga todo', async () => {
    const puts = montar();
    await userEvent.click(await screen.findByTestId('agente-oferta-general'));
    expect(puts[0]).toMatchObject({ encendido: false });
  });

  it('sin permiso de configuración se ve pero no se cambia', async () => {
    montar(false);
    expect(await screen.findByTestId('agente-oferta-general')).toBeDisabled();
    expect(screen.getByTestId('agente-oferta-ciudad-VE-GUAYANA')).toBeDisabled();
    expect(screen.getAllByText('Solo lo cambia quien tiene permiso de configuración.').length).toBe(
      1,
    );
  });
});
