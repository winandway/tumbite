import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { SuperAgentes } from './SuperAgentes';
import { Agente } from '../agente/Agente';

/**
 * C-DOS-CAJAS-VISIBLES (14 dic 2026, Gerencia por orden de Richard): la confusión de la semana vino de
 * hablar del fondo en bolívares como si fuera saldo para vender. Las dos cajas del Gerente de Zona se
 * ven SIEMPRE juntas, cada una con su nombre y su moneda: en su panel y en la tabla «Saldo de Gerentes
 * de Zona» del superadmin (antes decía solo «Fondo $0.00» aunque tuviera bolívares).
 */
const AG = (o: Record<string, unknown> = {}) => ({
  id: 'ag-1',
  nombre: 'Punto Ejemplo',
  correo: 'punto@ejemplo.com',
  telefono: '+584140000000',
  idioma: 'es',
  zonaId: 'VE-EJ-UNO',
  ciudad: 'Zona Uno',
  direccion: '',
  horario: '',
  estado: 'activo',
  conClave: true,
  pagosBloqueados: false,
  topePago: 10000,
  topeDia: 50000,
  topeVenta: 10000,
  topeDeuda: 50000,
  avisoFondo: 0,
  fondo: 5000,
  fondoBs: 12_222_280,
  fondoBajo: false,
  deuda: 0,
  fondoRecibido: 0,
  pagado: 0,
  pagos: 0,
  vendido: 0,
  ventas: 0,
  ...o,
});

const YO = {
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
  fondo: 5000,
  fondoBajo: false,
  fondoBs: { disponible: 12_222_280, bajo: false, enRevision: 0 },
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
};

function servidor() {
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0];
    const json = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s });
    if (ruta === '/datos/admin/agentes')
      return json(200, {
        agentes: [AG(), AG({ id: 'ag-2', nombre: 'Punto Dólares', fondoBs: null })],
        ciudades: [],
        topes: { anotacionMaxima: 500000 },
      });
    if (ruta === '/datos/agent/me') return json(200, { agente: YO });
    return json(404, { error: 'no' });
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-DOS-CAJAS-VISIBLES: las dos cajas del Gerente, cada una con su nombre y su moneda', () => {
  it('la tabla del superadmin tiene «Saldo para vender (USD)» y «Fondo para pagar (Bs.)», con los bolívares', async () => {
    servidor();
    render(<SuperAgentes idioma="es" />);
    const tabla = await screen.findByTestId('agentes-tabla');
    const titulos = within(tabla)
      .getAllByRole('columnheader')
      .map((th) => th.textContent);
    expect(titulos).toContain('Saldo para vender (USD)');
    expect(titulos).toContain('Fondo para pagar (Bs.)');
    expect(screen.getByTestId('agente-saldo-vender-ag-1').textContent).toContain('50.00');
    expect(screen.getByTestId('agente-fondo-bs-ag-1').textContent).toContain('122.222,80');
    expect(screen.getByTestId('agente-fondo-bs-ag-2').textContent).toBe('—');
  });

  it('el panel del Gerente muestra las dos cajas juntas, con su nombre y su moneda', async () => {
    servidor();
    render(<Agente ruta="/es/gerente" idioma="es" />);
    const bs = await screen.findByTestId('agente-fondo-bs');
    const vender = screen.getByTestId('agente-saldo-vender');
    expect(bs.textContent).toContain('Fondo para pagar (Bs.)');
    expect(vender.textContent).toContain('Saldo para vender (USD)');
    expect(vender.textContent).toContain('50.00');
    expect(bs.parentElement).toBe(vender.parentElement);
  });
});
