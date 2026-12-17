import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') },
}));

import { MiFlotaSocio } from './MiFlotaSocio';
import { SuperSociosFlota } from './SuperSociosFlota';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia) — todos los países. El superadmin
 * crea al Socio de Flota con su código y su QR; el socio ve «Mi flota» con el vehículo y el estado de
 * cada conductor. Las respuestas del servidor se simulan con la forma exacta del contrato.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(respuestas: Record<string, (c: Llamada) => unknown>): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const c = {
      metodo: init?.method ?? 'GET',
      ruta: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(c);
    for (const [clave, f] of Object.entries(respuestas)) {
      const [m, r] = clave.split(' ');
      if (m === c.metodo && c.ruta.endsWith(r ?? ''))
        return new Response(JSON.stringify(f(c)), { status: m === 'POST' ? 201 : 200 });
    }
    return new Response(JSON.stringify({ error: 'sin simular' }), { status: 404 });
  });
  return llamadas;
}

const SOCIO = {
  id: 's1',
  nombre: 'Socio Ejemplo',
  codigo: 'EJEMPLO05',
  ciudad: 'Ciudad Ejemplo',
  cuenta: null,
  conductores: 0,
  enlace: 'https://divoox.com/join/EJEMPLO05',
};

describe('C-SOCIO-FLOTA · superadmin', () => {
  it('crea el socio, muestra su código, su enlace y el botón del QR para imprimir', async () => {
    let socios: unknown[] = [];
    const llamadas = servidor({
      'GET /datos/admin/socios-flota': () => ({ socios }),
      'POST /datos/admin/socios-flota': () => {
        socios = [SOCIO];
        return { socio: SOCIO };
      },
    });
    render(
      <SuperSociosFlota
        idioma="es"
        zonas={[{ id: 'VE-EJ-UNO', nombre: 'Ciudad Ejemplo', pais: 'VE' }]}
      />,
    );
    expect(await screen.findByText('Todavía no hay Fleet Partners.')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Nombre del Fleet Partner'), 'Socio Ejemplo');
    await userEvent.click(screen.getByRole('button', { name: 'Crear el Fleet Partner' }));
    expect((await screen.findByTestId('socio-flota-codigo')).textContent).toBe('EJEMPLO05');
    expect(screen.getByText('https://divoox.com/join/EJEMPLO05')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Descargar el QR para imprimir' })).toBeTruthy();
    const alta = llamadas.find((l) => l.metodo === 'POST');
    expect(alta?.cuerpo).toEqual({ nombre: 'Socio Ejemplo', zonaId: 'VE-EJ-UNO' });
  });
});

describe('C-SOCIO-FLOTA · «Mi flota» del socio', () => {
  const VISTA = {
    socio: {
      nombre: 'Socio Ejemplo',
      codigo: 'EJEMPLO05',
      ciudad: 'Ciudad Ejemplo',
      enlace: 'https://divoox.com/join/EJEMPLO05',
    },
    resumen: { total: 2, conectados: 1, aprobados: 1, enVerificacion: 1 },
    conductores: [
      {
        id: 'c1',
        nombre: 'Conductor Uno',
        desde: '2026-12-16 10:00:00',
        vehiculo: 'camion',
        estado: 'en_verificacion',
        conectado: false,
      },
      {
        id: 'c2',
        nombre: 'Conductor Dos',
        desde: '2026-12-16 11:00:00',
        vehiculo: 'motocarga',
        estado: 'aprobado',
        conectado: true,
      },
    ],
  };
  it('cada conductor con su vehículo y su estado, y los números de arriba', async () => {
    servidor({ 'GET /datos/socio-flota/mi-flota': () => VISTA });
    render(<MiFlotaSocio idioma="es" />);
    const tabla = await screen.findByTestId('mi-flota-tabla');
    expect(tabla.textContent).toContain('Camión');
    expect(tabla.textContent).toContain('En verificación');
    expect(tabla.textContent).toContain('Moto de carga');
    expect(tabla.textContent).toContain('Conectado ahora');
    expect(screen.getByText('EJEMPLO05')).toBeTruthy();
    // Solo mira: no hay botones para aprobar ni sacar a nadie.
    expect(screen.queryByRole('button', { name: /aprobar|sacar|quitar/i })).toBeNull();
  });
  it('en inglés', async () => {
    servidor({ 'GET /datos/socio-flota/mi-flota': () => VISTA });
    render(<MiFlotaSocio idioma="en" />);
    const tabla = await screen.findByTestId('mi-flota-tabla');
    expect(tabla.textContent).toContain('Truck');
    expect(tabla.textContent).toContain('Being verified');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Fleet Partner' })).toBeTruthy(),
    );
  });
});
