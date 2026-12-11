import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { type OperadorEquipo, OperadoresDelGerente, parteABp } from './SuperOperaciones';

/**
 * C-OPERACIONES-DESDE-SUPERADMIN (10 dic 2026) en el panel: en la ficha del Gerente de Zona, el
 * equipo agrega un Gerente de Operaciones con nombre y celular (parte 0 % y sin topes por defecto,
 * editables). Al guardar, la lista muestra al nuevo. Sin el Gerente activo no aparece el botón.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: Record<string, unknown> };

const NUEVO: OperadorEquipo = {
  id: 'op-nuevo',
  nombre: 'Carla Mendoza',
  telefono: '+584149990077',
  estado: 'activo',
  bloqueado: false,
  parteBp: 1_250,
  topeVentaDia: 50_000,
  topePagoDia: null,
  efectivoEnMano: 0,
  creadoEn: '2026-12-10 10:00:00',
};

function servidor() {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    pedidos.push({
      metodo: init?.method ?? 'GET',
      ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
      cuerpo: typeof init?.body === 'string' ? JSON.parse(init.body) : {},
    });
    return new Response(JSON.stringify({ id: NUEVO.id, operaciones: [NUEVO] }), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

function Ficha({ idioma = 'es' as 'es' | 'en', activo = true }) {
  const [lista, setLista] = useState<OperadorEquipo[]>([]);
  return (
    <OperadoresDelGerente
      idioma={idioma}
      lista={lista}
      dinero={(c) => `$${(c / 100).toFixed(2)}`}
      agenteId="ag1"
      pais="VE"
      puedeAgregar={activo}
      alAgregar={(r) => setLista(r.operaciones)}
    />
  );
}

describe('C-OPERACIONES-DESDE-SUPERADMIN en el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('agrega con nombre, celular, parte y tope, y la lista muestra al nuevo', async () => {
    const pedidos = servidor();
    const u = userEvent.setup();
    render(<Ficha />);
    expect(screen.getByText('Este Gerente de Zona no tiene Gerentes de Operaciones.')).toBeTruthy();
    await u.click(screen.getByTestId('super-operaciones-agregar'));
    // Valores por defecto: parte 0 y topes vacíos (sin tope).
    expect((screen.getByLabelText(/Su parte/) as HTMLInputElement).value).toBe('0');
    expect((screen.getByLabelText('Tope de ventas del día') as HTMLInputElement).value).toBe('');
    // Sin nombre ni celular no se puede guardar.
    expect((screen.getByTestId('super-operaciones-guardar') as HTMLButtonElement).disabled).toBe(
      true,
    );
    await u.type(screen.getByLabelText('Nombre y apellido'), 'Carla Mendoza');
    // El celular es una casilla con su tipo: las letras no entran.
    await u.type(screen.getByLabelText('Celular con WhatsApp'), '0414abc9990077');
    expect((screen.getByLabelText('Celular con WhatsApp') as HTMLInputElement).value).not.toMatch(
      /[a-z]/,
    );
    await u.clear(screen.getByLabelText(/Su parte/));
    await u.type(screen.getByLabelText(/Su parte/), '12.5');
    await u.type(screen.getByLabelText('Tope de ventas del día'), '500');
    await u.selectOptions(screen.getByTestId('super-op-vehiculo'), 'moto');
    await u.click(screen.getByTestId('super-operaciones-guardar'));
    await waitFor(() => expect(screen.getByText('Carla Mendoza')).toBeTruthy());
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/datos/admin/agentes/ag1/operaciones',
      cuerpo: {
        nombre: 'Carla Mendoza',
        vehiculo: 'moto',
        parteBp: 1_250,
        topeVentaDia: 50_000,
        topePagoDia: null,
      },
    });
    expect(String(pedidos[0]?.cuerpo.telefono).replace(/\D/g, '')).toBe('04149990077');
    // El formulario se cierra y el botón vuelve.
    expect(screen.queryByTestId('super-operaciones-formulario')).toBeNull();
    expect(screen.getByTestId('super-operaciones-agregar')).toBeTruthy();
  });

  it('un tope escrito que no es un monto no se manda como «sin tope»', async () => {
    const pedidos = servidor();
    const u = userEvent.setup();
    render(<Ficha />);
    await u.click(screen.getByTestId('super-operaciones-agregar'));
    await u.type(screen.getByLabelText('Nombre y apellido'), 'Carla Mendoza');
    await u.type(screen.getByLabelText('Celular con WhatsApp'), '04149990077');
    await u.type(screen.getByLabelText('Tope de ventas del día'), '1.2.3');
    expect((screen.getByTestId('super-operaciones-guardar') as HTMLButtonElement).disabled).toBe(
      true,
    );
    // El botón apagado se explica: dice qué está mal.
    expect(screen.getByTestId('super-operaciones-tope-mal').textContent).toContain('como un monto');
    expect(pedidos).toHaveLength(0);
  });

  it('en inglés, todo el formulario va en inglés', async () => {
    servidor();
    const u = userEvent.setup();
    render(<Ficha idioma="en" />);
    await u.click(screen.getByRole('button', { name: 'Add Operations Manager' }));
    expect(screen.getByLabelText('First and last name')).toBeTruthy();
    expect(screen.getByLabelText('Mobile number with WhatsApp')).toBeTruthy();
    expect(screen.getByLabelText('Daily sales limit')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('con el Gerente suspendido no aparece el botón', () => {
    render(<Ficha activo={false} />);
    expect(screen.queryByTestId('super-operaciones-agregar')).toBeNull();
  });

  it('la parte va de 0 % a 50 %', () => {
    expect(parteABp('')).toBe(0);
    expect(parteABp('12,5')).toBe(1_250);
    expect(parteABp('50')).toBe(5_000);
    expect(parteABp('51')).toBeNull();
    expect(parteABp('abc')).toBeNull();
  });
});
