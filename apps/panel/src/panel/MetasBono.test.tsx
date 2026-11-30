import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetasBono } from './MetasBono';
import { PermisosContexto } from './permisosPanel';

/**
 * 0.5b-3 en el panel (30 nov 2026) — todos los países. El equipo ve cada meta con lo dado y los
 * ganadores, la pausa o reanuda, y arma una nueva (en centavos y en UTC, como la guarda el servidor).
 * Sin el permiso de configurar dinero, solo se ve. Datos neutros.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function montar(puede = true) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (init?.method === 'POST') return json({ id: 'meta-2' }, 201);
    return json({
      metas: [
        {
          id: 'meta-1',
          nombre: 'Veinte viajes',
          ciudad: 'Ciudad de ejemplo',
          servicios: ['moto'],
          objetivo: 20,
          bono: 500,
          moneda: 'USD',
          presupuesto: 10000,
          topeGanadores: 20,
          inicio: '2026-12-01 00:00:00',
          fin: '2026-12-07 00:00:00',
          activa: true,
          dado: 1500,
          ganadores: 3,
        },
      ],
      zonas: [{ id: 'ZZ-EJEMPLO', nombre: 'Ciudad de ejemplo', pais: 'VE', moneda: 'USD' }],
    });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'dinero.configurar',
        recargar: () => undefined,
      }}
    >
      <MetasBono idioma="es" />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('0.5b-3 · bonos por meta en el panel', () => {
  it('muestra lo dado y los ganadores, y pausa la meta', async () => {
    const llamadas = montar();
    const lista = await screen.findByTestId('metas-lista');
    await within(lista).findByText('Veinte viajes');
    expect(within(lista).getByText(/3 ganadores \/ 20/)).toBeTruthy();
    await userEvent.click(screen.getByTestId('meta-activa-meta-1'));
    const pausa = llamadas.find((l) => l.url.includes('/meta-1/activa'));
    expect(pausa?.cuerpo).toEqual({ activa: false });
  });

  it('arma una meta en centavos, con sus servicios y fechas en UTC', async () => {
    const llamadas = montar();
    await screen.findByTestId('meta-form');
    const form = screen.getByTestId('meta-form');
    await userEvent.type(
      within(form).getByLabelText('Nombre que ve el conductor'),
      'Fin de semana',
    );
    await userEvent.selectOptions(within(form).getByLabelText('Ciudad'), 'ZZ-EJEMPLO');
    const desde = within(form).getByLabelText('Desde');
    const hasta = within(form).getByLabelText('Hasta');
    await userEvent.type(desde, '2026-12-05T08:00');
    await userEvent.type(hasta, '2026-12-07T22:00');
    await userEvent.click(screen.getByTestId('meta-crear'));
    const post = llamadas.find((l) => l.metodo === 'POST');
    expect(post?.cuerpo).toMatchObject({
      nombre: 'Fin de semana',
      zonaId: 'ZZ-EJEMPLO',
      servicios: ['moto'],
      objetivo: 20,
      bono: 500,
      presupuesto: 10000,
      topeGanadores: null,
    });
    expect(String((post?.cuerpo as { inicio: string }).inicio)).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    );
  });

  it('sin permiso de configurar dinero, se ve pero no se arma ni se pausa', async () => {
    montar(false);
    await screen.findByText('Veinte viajes');
    expect(screen.queryByTestId('meta-form')).toBeNull();
    expect(screen.queryByTestId('meta-activa-meta-1')).toBeNull();
  });
});
