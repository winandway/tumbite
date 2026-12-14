import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { DatosBilleteraGerente } from '@tumbite/compartido';
import { BilleteraGerente, VistaBilletera } from './BilleteraGerente';
import { BilleteraVentas } from './BilleteraVentas';

/**
 * C-BILLETERA-GANANCIAS (14 dic 2026, Richard por Gerencia): «Mi billetera» del Gerente de Zona en su
 * panel web. Lo grande de arriba es el total por cobrar (sin cortes de semana); la semana recién
 * cerrada que el reloj todavía no liquidó sale «Calculando», nunca desaparece.
 */
const DATOS: DatosBilleteraGerente = {
  porCobrar: [{ moneda: 'USD', total: 280 }],
  enCurso: [{ moneda: 'USD', total: 40 }],
  porPagar: [{ moneda: 'USD', total: 240 }],
  cobrado: [],
  ganado: [{ moneda: 'USD', total: 280 }],
  meses: [
    { mes: '2026-12', moneda: 'USD', venta: 40, equipo: 222, total: 262 },
    { mes: '2026-11', moneda: 'USD', venta: 0, equipo: 18, total: 18 },
  ],
  historial: [
    {
      id: null,
      semana: '2026-12-14',
      moneda: 'USD',
      origen: 'venta',
      total: 40,
      estado: 'en_curso',
      pagadaEn: null,
      referencia: null,
    },
    {
      id: null,
      semana: '2026-12-07',
      moneda: 'USD',
      origen: 'equipo',
      total: 222,
      estado: 'calculando',
      pagadaEn: null,
      referencia: null,
    },
    {
      id: 'l1',
      semana: '2026-11-30',
      moneda: 'USD',
      origen: 'equipo',
      total: 18,
      estado: 'por_pagar',
      pagadaEn: null,
      referencia: null,
    },
  ],
  pctVenta: 10,
  pctEquipo: 15,
  ventas: null,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-BILLETERA-GANANCIAS: «Mi billetera» del Gerente en la web', () => {
  it('arriba, grande, el total por cobrar; cada mes con su venta de saldo y su equipo; la semana recién cerrada «Calculando»', () => {
    render(<VistaBilletera datos={DATOS} idioma="es" />);
    expect(screen.getByTestId('billetera-por-cobrar').textContent).toContain('2.80');
    expect(screen.getByTestId('billetera-esta-semana').textContent).toContain('0.40');
    expect(screen.getByTestId('billetera-por-pagar').textContent).toContain('2.40');
    const dic = screen.getByTestId('billetera-mes-2026-12-USD').textContent ?? '';
    expect(dic).toContain('Diciembre 2026');
    expect(dic).toContain('Venta de saldo (10 %)');
    expect(dic).toContain('Lo que Divoox gana con tu equipo (15 %)');
    const cerrada = screen.getByTestId('billetera-liq-2026-12-07-equipo').textContent ?? '';
    expect(cerrada).toContain('Semana del 7 dic');
    expect(cerrada).toContain('Calculando');
    expect(screen.getByTestId('billetera-liq-2026-11-30-equipo').textContent).toContain(
      'Por pagar',
    );
  });

  it('debajo de cada total grande, su equivalente en bolívares a la tasa BCV del día; sin tasa, nada', () => {
    render(
      <VistaBilletera datos={{ ...DATOS, tasa: { tasa: 400, fecha: '2026-12-13' } }} idioma="es" />,
    );
    expect(screen.getByTestId('billetera-por-cobrar-bs').textContent).toBe(
      '≈ Bs 1.120,00 · tasa BCV del 13 dic',
    );
    cleanup();
    render(<VistaBilletera datos={DATOS} idioma="es" />);
    expect(screen.queryByTestId('billetera-por-cobrar-bs')).toBeNull();
  });

  it('en inglés, con sus palabras', () => {
    render(<VistaBilletera datos={DATOS} idioma="en" />);
    expect(screen.getByText('Total to collect')).toBeTruthy();
    expect(screen.getByTestId('billetera-mes-2026-12-USD').textContent).toContain('December 2026');
    expect(screen.getByTestId('billetera-liq-2026-12-07-equipo').textContent).toContain(
      'Week of Dec 7',
    );
  });

  it('la pide al servidor con su sesión', async () => {
    const rutas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      rutas.push(String(url).replace(/^https?:\/\/[^/]+/, ''));
      return new Response(JSON.stringify({ billetera: DATOS }));
    });
    render(<BilleteraGerente idioma="es" />);
    expect(await screen.findByTestId('billetera-gerente')).toBeTruthy();
    expect(rutas).toContain('/datos/agent/wallet');
  });

  it('un Gerente de Estados Unidos no ve bolívares ni tasa BCV en el dinero de sus ventas', () => {
    const ventas = {
      prepago: false,
      cobrado: { usd: 6_000, bs: 0, usdDeBs: 0, ventas: 4 },
      entregado: { usd: 0, bs: 0, usdDeBs: 0 },
      enSuPoder: { usd: 6_000, bs: 0 },
      debe: 0,
      cuadre: { ventasUsd: 6_000, libroUsd: 6_000, cuadra: true, descuadradas: [] },
      movimientos: [],
    };
    const { container } = render(
      <BilleteraVentas datos={ventas} idioma="en" dinero={(c) => `$${c / 100}`} />,
    );
    expect(screen.queryByTestId('billetera-bs')).toBeNull();
    expect(container.textContent).not.toMatch(/bol[ií]var|BCV/i);
    cleanup();
    render(
      <BilleteraVentas
        datos={{ ...ventas, prepago: true }}
        idioma="es"
        dinero={(c) => `$${c / 100}`}
      />,
    );
    expect(screen.getByTestId('billetera-bs')).toBeTruthy();
  });
});
