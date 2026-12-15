import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type OperadorEquipo, OperadoresDelGerente } from './SuperOperaciones';
import { DatosEquipoGerente } from './DatosEquipoGerente';

/**
 * C-CONTACTO-DE-ATENCION (15 dic 2026): el Gerente de Zona (desde «Datos para mi equipo») y el equipo
 * (desde la ficha del Gerente en el panel de control) eligen QUIÉN atiende a los conductores.
 */
const LORIANA: OperadorEquipo = {
  id: 'op-1',
  nombre: 'Loriana Ejemplo',
  telefono: '+584140000001',
  estado: 'activo',
  bloqueado: false,
  parteBp: 0,
  topeVentaDia: null,
  topePagoDia: null,
  efectivoEnMano: 0,
  creadoEn: '2026-12-10 10:00:00',
};

const DATOS_VACIOS = {
  telefono: null,
  whatsapp: null,
  grupoUrl: null,
  venta: null,
  pagoMovil: null,
  formasPago: [],
};

type Pedido = { metodo: string; ruta: string; cuerpo: Record<string, unknown> };
function servidor(respuestas: Record<string, unknown>) {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    pedidos.push({
      metodo: init?.method ?? 'GET',
      ruta,
      cuerpo: typeof init?.body === 'string' ? JSON.parse(init.body) : {},
    });
    return new Response(JSON.stringify(respuestas[ruta] ?? {}), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-CONTACTO-DE-ATENCION en el panel', () => {
  it('en la ficha del Gerente, el equipo hace a Loriana contacto de atención', async () => {
    const pedidos = servidor({
      '/datos/admin/agentes/ag1/atencion': { operaciones: [{ ...LORIANA, atiende: true }] },
    });
    const dentro = vi.fn();
    render(
      <OperadoresDelGerente
        idioma="es"
        lista={[LORIANA]}
        dinero={(c) => `$${c}`}
        agenteId="ag1"
        pais="VE"
        alCorregir={dentro}
      />,
    );
    await userEvent.click(screen.getByTestId('super-op-atiende'));
    await waitFor(() => expect(dentro).toHaveBeenCalled());
    const p = pedidos.find((x) => x.ruta.endsWith('/atencion'));
    expect(p?.metodo).toBe('PUT');
    expect(p?.cuerpo).toEqual({ operadorId: 'op-1' });
    expect(dentro.mock.calls[0]?.[1]).toContain('Loriana Ejemplo');
  });

  it('quien ya atiende lo dice y ofrece volver al Gerente de Zona (manda null)', async () => {
    const pedidos = servidor({
      '/datos/admin/agentes/ag1/atencion': { operaciones: [LORIANA] },
    });
    render(
      <OperadoresDelGerente
        idioma="es"
        lista={[{ ...LORIANA, atiende: true }]}
        dinero={(c) => `$${c}`}
        agenteId="ag1"
        pais="VE"
        alCorregir={() => undefined}
      />,
    );
    expect(screen.getByText('Atiende a los conductores')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Volver al Gerente de Zona' }));
    await waitFor(() => expect(pedidos.some((x) => x.metodo === 'PUT')).toBe(true));
    expect(pedidos.find((x) => x.metodo === 'PUT')?.cuerpo).toEqual({ operadorId: null });
  });

  it('el Gerente de Zona ve el selector con su equipo y guarda su elección', async () => {
    const base = {
      zona: { id: 'VE-X', nombre: 'Valencia', pais: 'VE' },
      pagoMovilDelPais: true,
      conductores: 3,
      datos: DATOS_VACIOS,
      incompleto: false,
      operadores: [{ id: 'op-1', nombre: 'Loriana Ejemplo' }],
    };
    const pedidos = servidor({
      '/datos/gerente-zona/datos-equipo': { ...base, atiendeOperadorId: null },
      '/datos/gerente-zona/contacto-atencion': { ...base, atiendeOperadorId: 'op-1' },
    });
    render(<DatosEquipoGerente idioma="es" nombre="José" />);
    const sel = await screen.findByTestId('datos-equipo-atiende-elegir');
    await userEvent.selectOptions(sel, 'op-1');
    await waitFor(() =>
      expect(pedidos.some((x) => x.ruta === '/datos/gerente-zona/contacto-atencion')).toBe(true),
    );
    expect(pedidos.find((x) => x.metodo === 'PUT')?.cuerpo).toEqual({ operadorId: 'op-1' });
  });

  it('sin Gerentes de Operaciones no aparece el selector', async () => {
    servidor({
      '/datos/gerente-zona/datos-equipo': {
        zona: { id: 'VE-X', nombre: 'Valencia', pais: 'VE' },
        pagoMovilDelPais: true,
        conductores: 0,
        datos: DATOS_VACIOS,
        incompleto: false,
        operadores: [],
        atiendeOperadorId: null,
      },
    });
    render(<DatosEquipoGerente idioma="es" nombre="José" />);
    await screen.findByTestId('datos-equipo');
    expect(screen.queryByTestId('datos-equipo-atiende')).toBeNull();
  });
});
