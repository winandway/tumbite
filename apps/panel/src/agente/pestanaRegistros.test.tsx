import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente } from './Agente';

/**
 * C-PALANCAS-GERENTE (12 dic 2026): la pestaña «Registros» del panel del gerente existe SOLO si el
 * superadministrador le encendió «Ver registros de su ciudad». Sin el permiso no se ve ni se pide.
 */
const YO = {
  nombre: 'Gerente De Ejemplo',
  ciudad: 'Ciudad De Ejemplo',
  servicioActivo: true,
  moneda: 'USD',
  pagaEn: 'USD',
  tasa: null,
  fondo: 10_000,
  fondoBajo: false,
  deuda: 0,
  pagadoHoy: 0,
  vendidoHoy: 0,
  topePago: 10_000,
  topeDia: 50_000,
  topeVenta: 10_000,
  ventaMinima: 100,
  topeDeuda: 50_000,
  pagosBloqueados: false,
  tienePin: true,
  pais: 'VE',
};
const cifras = { hoy: 3, ayer: 1, dias7: 4, dias30: 9, total: 40, celular: 3 };
const REGISTROS = {
  alcance: 'zonas',
  zonas: [{ id: 'ZONA-1', nombre: 'Ciudad De Ejemplo' }],
  hoy: '2026-12-12',
  totales: { clientes: cifras, conductores: { ...cifras, aprobados: 2 }, comercios: cifras },
  porCiudad: [],
  porDia: [],
  conContacto: false,
  recientes: [],
};

function servidor(permisos: Record<string, boolean> | undefined) {
  const pedidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    pedidas.push(ruta);
    if (ruta === '/datos/agent/me')
      return new Response(JSON.stringify({ agente: { ...YO, ...(permisos ? { permisos } : {}) } }));
    if (ruta === '/datos/agent/signups') return new Response(JSON.stringify(REGISTROS));
    // Lo demás del panel (equipo, promo, retiros) no viene al caso: sin datos, esas piezas no se dibujan.
    return new Response(JSON.stringify({ error: 'No hay datos.' }), { status: 404 });
  });
  return pedidas;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-PALANCAS-GERENTE: la pestaña «Registros»', () => {
  it.each([
    ['sin la lista de permisos (servidor de antes)', undefined],
    ['con el permiso apagado', { 'registros.ver': false, 'registros.contacto': true }],
  ])('%s: no hay pestaña y nunca se piden los registros', async (_, permisos) => {
    const pedidas = servidor(permisos);
    render(<Agente ruta="/es/gerente" idioma="es" />);
    await screen.findByTestId('agente-inicio');
    expect(screen.queryByRole('button', { name: 'Registros' })).toBeNull();
    expect(pedidas).not.toContain('/datos/agent/signups');
  });

  it('con el permiso encendido aparece la pestaña y muestra sus registros', async () => {
    const pedidas = servidor({ 'registros.ver': true });
    render(<Agente ruta="/es/gerente" idioma="es" />);
    await screen.findByTestId('agente-inicio');
    expect(pedidas).not.toContain('/datos/agent/signups');
    await userEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect((await screen.findByTestId('registros-clientes')).textContent).toContain('3 hoy');
    expect(pedidas.filter((r) => r === '/datos/agent/signups')).toHaveLength(1);
  });
});
