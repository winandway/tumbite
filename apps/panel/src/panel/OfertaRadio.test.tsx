import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RADIO_OFERTA_DE_FABRICA } from '@tumbite/compartido';
import { OfertaRadio } from './OfertaRadio';
import { PermisosContexto } from './permisosPanel';

/**
 * C-RADIO-OFERTA-PRECIO en el panel — todos los países. El equipo ve lo de fábrica de cada servicio y
 * agrega distancias propias por servicio o país; lo que no cuadra no se manda; sin permiso de
 * configuración, solo lo ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function montar(puede = true, idioma: 'es' | 'en' = 'es') {
  const llamadas: { metodo: string; cuerpo: unknown }[] = [];
  let guardado: { ajustes: unknown[] } = { ajustes: [] };
  let cambio: string | null = null;
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as typeof guardado) : undefined;
    llamadas.push({ metodo: init?.method ?? 'GET', cuerpo });
    if (init?.method === 'PUT' && cuerpo) {
      guardado = cuerpo;
      cambio = '2026-12-17 01:10:00';
    }
    return json({
      ...guardado,
      deFabrica: RADIO_OFERTA_DE_FABRICA,
      techoMaximo: 30,
      actualizadoEn: cambio,
      actualizadoPor: cambio ? 'Soporte Divoox' : null,
      paises: ['US', 'VE'],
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
      <OfertaRadio idioma={idioma} />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-RADIO-OFERTA-PRECIO: la distancia máxima hasta la recogida en Configuración', () => {
  it('muestra lo de fábrica; agrega una fila para Moto en Venezuela y la guarda', async () => {
    const llamadas = montar();
    const fabrica = await screen.findByTestId('oferta-radio-fabrica');
    expect(fabrica.textContent).toContain('empieza en 3 km');
    expect(fabrica.textContent).toContain('nunca más de 7 km');
    await userEvent.click(screen.getByTestId('oferta-radio-agregar'));
    await userEvent.selectOptions(screen.getByLabelText('País'), 'VE');
    const inicial = screen.getByTestId('oferta-radio-inicialKm-0') as HTMLInputElement;
    await userEvent.clear(inicial);
    await userEvent.type(inicial, '2,5');
    await userEvent.click(screen.getByTestId('oferta-radio-guardar'));
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado');
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.cuerpo).toEqual({
      ajustes: [
        {
          servicio: 'moto',
          pais: 'VE',
          inicialKm: 2.5,
          porMinutoKm: 1,
          kmPorKmViaje: 1,
          techoKm: 7,
        },
      ],
    });
    expect(await screen.findByText(/Último cambio: .*Soporte Divoox/)).toBeInTheDocument();
  });

  it('no manda un inicio mayor que el tope ni números fuera de rango', async () => {
    const llamadas = montar();
    await userEvent.click(await screen.findByTestId('oferta-radio-agregar'));
    const inicial = screen.getByTestId('oferta-radio-inicialKm-0') as HTMLInputElement;
    await userEvent.clear(inicial);
    await userEvent.type(inicial, '9');
    await userEvent.click(screen.getByTestId('oferta-radio-guardar'));
    expect(await screen.findByRole('alert')).toHaveTextContent('no puede ser mayor');
    await userEvent.clear(inicial);
    await userEvent.type(inicial, '99');
    await userEvent.click(screen.getByTestId('oferta-radio-guardar'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa los números');
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });

  it('sin permiso de configuración solo se ve; en inglés, los textos en inglés', async () => {
    montar(false, 'en');
    expect(await screen.findByText('Maximum distance to pickup')).toBeInTheDocument();
    expect(screen.queryByTestId('oferta-radio-agregar')).toBeNull();
    expect(
      screen.getByText('Only people with settings permission can change it.'),
    ).toBeInTheDocument();
  });
});
