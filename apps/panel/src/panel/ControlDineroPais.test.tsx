import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ControlDinero } from './ControlDinero';

/**
 * C-AJUSTES-PAIS-PROPIO (20 nov 2026) — todos los países. Al cambiar de pestaña de país en Ajustes,
 * las casillas del país anterior seguían en pantalla mientras llegaba el nuevo, y el bloque «Plazo de
 * papeles» se quedaba con ellas para siempre: guardar ahí escribía los valores de un país en otro.
 */
const politica = (dias: number) => ({
  dias,
  paraEmpezar: [],
  exentos: [],
  asistente: dias > 0,
  aprobacionAutomatica: false,
});
const config = (moneda: string, dias: number) => ({
  moneda,
  decimales: 2,
  comisionPb: null,
  cargoFijo: 0,
  topeEfectivoDiario: null,
  tarifas: null,
  topes: null,
  plazoPapeles: politica(dias),
});

function servidor(extra: Record<string, unknown> = {}) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  let soltarVenezuela = () => {};
  const esperaVenezuela = new Promise<void>((listo) => {
    soltarVenezuela = listo;
  });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({ url, metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    let r: unknown = {};
    if (url.includes('/admin/retiros'))
      r = { activos: false, apagadosPorVariable: false, porEstado: [] };
    if (url.includes('/admin/liquidaciones'))
      r = { revision: [], atrasadas: [], absorbidoSinCobro: [] };
    if (url.includes('/admin/abonos-fallidos')) r = { abonos: [] };
    if (url.includes('/admin/conciliacion')) r = { conciliaciones: [] };
    if (url.includes('/admin/puntos-venta')) r = { puntos: [] };
    if (url.includes('/admin/paises/US')) r = { config: config('USD', 0) };
    if (url.includes('/admin/paises/VE')) {
      if (metodo === 'GET') await esperaVenezuela;
      r = { config: { ...config('VES', 30), ...extra } };
    }
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return { llamadas, soltarVenezuela: () => soltarVenezuela() };
}

describe('C-AJUSTES-PAIS-PROPIO: cada país enseña y guarda solo lo suyo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('al cambiar de país no queda en pantalla nada del anterior, y se guarda lo del país elegido', async () => {
    const s = servidor();
    render(<ControlDinero idioma="es" />);
    const dias = await screen.findByTestId('politica-dias');
    expect(dias).toHaveValue('0');

    await userEvent.click(screen.getByRole('tab', { name: 'VE' }));
    // Venezuela todavía no llegó: las casillas de Estados Unidos no pueden seguir ahí.
    expect(screen.queryByTestId('politica-dias')).not.toBeInTheDocument();

    s.soltarVenezuela();
    await waitFor(() => expect(screen.getByTestId('politica-dias')).toHaveValue('30'));

    await userEvent.click(screen.getByTestId('politica-guardar'));
    await waitFor(() => {
      const guardado = s.llamadas.find((l) => l.metodo === 'PUT');
      expect(guardado?.url).toContain('/admin/paises/VE');
      expect(guardado?.cuerpo).toMatchObject({ plazoPapeles: { dias: 30 } });
    });
  });
});

describe('C-RECARGA-MONTO-RECIBIDO: el porcentaje máximo que puede llegar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('entrar y salir de la casilla no cambia 105,5; acepta coma o punto; un texto deja lo que había', async () => {
    const s = servidor({ recargaRecibidaMaxPb: 10_550 });
    s.soltarVenezuela();
    render(<ControlDinero idioma="es" />);
    await userEvent.click(await screen.findByRole('tab', { name: 'VE' }));
    const casilla = await screen.findByTestId('recarga-recibida-max');
    expect(casilla).toHaveValue('105.5');
    await userEvent.click(casilla);
    await userEvent.tab();
    expect(casilla).toHaveValue('105.5');
    for (const [escrito, queda] of [
      ['150,25', '150.25'],
      ['doscientos', '150.25'],
      ['', '150.25'],
      ['5000', '1000'],
      ['50', '100'],
      ['120.5', '120.5'],
    ] as const) {
      await userEvent.clear(casilla);
      if (escrito) await userEvent.type(casilla, escrito);
      await userEvent.tab();
      expect(casilla).toHaveValue(queda);
    }
    await userEvent.click(screen.getByRole('button', { name: /Guardar .*pa[ií]s|Guardar país/i }));
    await waitFor(() =>
      expect(s.llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
        recargaRecibidaMaxPb: 12_050,
      }),
    );
  });
});

describe('C-RECARGA-SIN-COMPROBANTE: el interruptor y los topes en Control de dinero', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nace apagado; se enciende con sus topes; una cifra fuera de rango deja la que había', async () => {
    const s = servidor({});
    s.soltarVenezuela();
    render(<ControlDinero idioma="es" />);
    await userEvent.click(await screen.findByRole('tab', { name: 'VE' }));
    const activa = await screen.findByTestId('sin-comprobante-activa');
    expect(activa).not.toBeChecked();
    await userEvent.click(activa);
    const maximo = screen.getByTestId('sin-comprobante-maximo');
    // Lo que decidió Richard el 31 dic 2026: quien solo marca la casilla enciende con 6 y 20.
    expect(maximo).toHaveValue('6');
    expect(screen.getByTestId('sin-comprobante-maximoDia')).toHaveValue('20');
    for (const [escrito, queda] of [
      ['101', '6'],
      ['nada', '6'],
      ['15', '15'],
    ] as const) {
      await userEvent.clear(maximo);
      await userEvent.type(maximo, escrito);
      await userEvent.tab();
      expect(maximo).toHaveValue(queda);
    }
    await userEvent.click(screen.getByRole('button', { name: /Guardar .*pa[ií]s|Guardar país/i }));
    await waitFor(() =>
      expect(s.llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
        recargaSinComprobante: { activa: true, maximo: 1_500, maximoDia: 2_000 },
      }),
    );
  });
});
