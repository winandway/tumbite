import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperAgentes } from './SuperAgentes';

/**
 * C-SALDO-PREPAGO-GERENTE (8 dic 2026) — Venezuela. Cómo cobra el Gerente su comisión es un ajuste de
 * la ciudad que el superadmin cambia sin tocar código: a) sumada a su saldo cada lunes (de fábrica),
 * b) aparte, c) descuento al cargar. Solo se ofrece donde se paga en bolívares (saldo prepago).
 * Comprobado en ROJO sin el selector.
 */
const CIUDAD = (o: Record<string, unknown> = {}) => ({
  zonaId: 'VE-EJ-UNO',
  nombre: 'Zona Uno',
  pais: 'VE',
  moneda: 'USD',
  activo: true,
  pagaEn: 'VES',
  minimo: 500,
  topeConductorDia: 20000,
  comisionBp: 1000,
  comisionDeFabrica: true,
  dobleFirmaDesde: null,
  saldoPrepago: true,
  comisionSaldo: 'sumar_saldo',
  agentes: 1,
  ...o,
});

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(ciudades: unknown[]): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).split('?')[0] ?? '';
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
    llamadas.push({ metodo, ruta, cuerpo });
    const json = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes'))
      return json(200, { agentes: [], ciudades, topes: { anotacionMaxima: 500000 } });
    if (metodo === 'PUT' && ruta.includes('/agentes-ciudad/')) return json(200, { ciudades });
    return json(404, { error: `sin simular: ${metodo} ${ruta}` });
  });
  return llamadas;
}

describe('C-SALDO-PREPAGO-GERENTE: la comisión del saldo es un ajuste de la ciudad', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('en bolívares ofrece las tres opciones, viene en «sumar a su saldo» y guarda la elegida', async () => {
    const llamadas = servidor([CIUDAD()]);
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const form = await screen.findByTestId('agentes-ciudad-form');
    const sel = within(form).getByTestId('agentes-ciudad-comision-saldo') as HTMLSelectElement;
    expect(sel.value).toBe('sumar_saldo');
    expect([...sel.options].map((o) => o.textContent)).toEqual([
      'Se suma a su saldo para vender cada lunes',
      'Se la pagamos aparte',
      'Descuento al cargarle saldo (paga 90, recibe 100)',
    ]);
    await userEvent.selectOptions(sel, 'pago_aparte');
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      comisionSaldo: 'pago_aparte',
    });
  });

  it('en dólares no se ofrece (el saldo no es prepago)', async () => {
    servidor([CIUDAD({ pagaEn: 'USD', pais: 'US', saldoPrepago: false })]);
    render(<SuperAgentes idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const form = await screen.findByTestId('agentes-ciudad-form');
    expect(within(form).queryByTestId('agentes-ciudad-comision-saldo')).toBeNull();
  });
});
