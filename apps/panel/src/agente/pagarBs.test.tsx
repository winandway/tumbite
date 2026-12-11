import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Agente } from './Agente';

/**
 * C-COBRO-BS-SIN-DOLARES (11 dic 2026) — Venezuela. Con fondo en bolívares y 0 en dólares, «Pagar» está
 * encendido; y si está apagado, la pantalla dice por qué. Comprobado en ROJO con el botón de antes.
 */
const yo = (disponible: number) => ({
  nombre: 'Gerente de Ejemplo',
  correo: '',
  idioma: 'es',
  zona: 'z',
  zonas: [],
  ciudad: 'Ciudad de Ejemplo',
  pais: 'VE',
  servicioActivo: true,
  moneda: 'USD',
  pagaEn: 'VES',
  tasa: null,
  fondo: 0,
  fondoBajo: true,
  fondoBs: { disponible, bajo: false, enRevision: 0 },
  deuda: 0,
  pagadoHoy: 0,
  vendidoHoy: 0,
  topePago: 10_000,
  topeDia: 50_000,
  topeVenta: 10_000,
  ventaMinima: 100,
  topeDeuda: 50_000,
  topeVentaDia: 50_000,
  pagosBloqueados: false,
  tienePin: true,
});

function servidor(disponible: number) {
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    return ruta === '/datos/agent/me'
      ? new Response(JSON.stringify({ agente: yo(disponible) }), { status: 200 })
      : new Response(JSON.stringify({ error: 'no' }), { status: 404 });
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-COBRO-BS-SIN-DOLARES: el botón «Pagar»', () => {
  it('con bolívares y sin dólares, está encendido', async () => {
    servidor(12_222_280);
    render(<Agente ruta="/es/gerente" idioma="es" />);
    const boton = await screen.findByTestId('agente-ir-pagar');
    expect((boton as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId('agente-sin-fondo')).toBeNull();
  });

  it('sin bolívares, está apagado y dice por qué', async () => {
    servidor(0);
    render(<Agente ruta="/es/gerente" idioma="es" />);
    const boton = await screen.findByTestId('agente-ir-pagar');
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('agente-sin-fondo').textContent).toContain(
      'Sin fondo no puedes pagar',
    );
  });
});
