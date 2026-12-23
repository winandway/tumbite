import * as lector from '@tumbite/compartido/src/lecturaWeb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RetirosPorPagar } from './Retiros';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026) en el panel del Gerente: el retiro por pagar con el monto en
 * dólares y bolívares y los datos para copiar; sin captura «Marcar como pagado» no se habilita y lo
 * dice; con la captura subida se manda con ella.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const RETIRO = {
  id: 'r1',
  monto: 2_000,
  moneda: 'USD',
  pais: 'VE',
  banco: '0102',
  bancoNombre: 'Banco de Venezuela',
  cedula: 'V-12345678',
  telefono: '0414-0000001',
  estado: 'pendiente',
  conCaptura: false,
  referencia: '',
  pagoMontoLocal: null,
  pagadoEn: null,
  creadoEn: '2026-12-07 10:00:00',
  horas: 3,
  atrasado: false,
  conductor: 'Carlos Ejemplo',
  gerente: null,
  montoLocal: 1_000_000,
};

function servidor() {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    const esJson = typeof init?.body === 'string';
    pedidos.push({ metodo, ruta, cuerpo: esJson ? JSON.parse(String(init?.body)) : init?.body });
    const datos =
      ruta === '/datos/agent/withdrawals'
        ? {
            horas: 72,
            tasa: { tasa: 500, fecha: '2026-12-07' },
            retiros: [RETIRO],
            caja: { enMano: 13_000, enRevision: 1 },
          }
        : ruta.endsWith('/proof')
          ? { captura: 'foto:retiro-pm/r1/abc' }
          : { retiro: { ...RETIRO, estado: 'pagado' } };
    return new Response(JSON.stringify(datos), {
      status: ruta.endsWith('/proof') ? 201 : 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

describe('C-RETIRO-PAGO-MOVIL en el panel del Gerente', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('compara centavos de bolívar, excluye pagados y no revela la caja en Operaciones', async () => {
    const retiros = [
      { ...RETIRO, horas: 73, atrasado: true },
      { ...RETIRO, id: 'r2', estado: 'pagado' },
    ];
    const datos = {
      retiros,
      horas: 72,
      tasa: { tasa: 500 },
      caja: { fondoBs: { disponible: 900000, cargado: 900000, movimientos: [] } },
    };
    vi.stubGlobal('fetch', async () => Response.json(datos));
    const vista = render(<RetirosPorPagar idioma="es" />);
    const resumen = await screen.findByTestId('resumen-retiros');
    expect(resumen.textContent).toContain('Faltan');
    expect(resumen.textContent).toContain('Fuera de plazo · 1');
    expect(resumen.textContent).toContain('1 retiro por pagar');
    vista.unmount();
    vi.stubGlobal('fetch', async () => Response.json({ ...datos, caja: undefined }));
    render(<RetirosPorPagar idioma="en" />);
    expect((await screen.findByTestId('resumen-retiros')).textContent).toContain(
      'Never use personal funds',
    );
    expect(screen.queryByText(/Shortfall/)).toBeNull();
  });
  it('C-CAJA-GERENTE: muestra el dinero de Divoox que tiene en la mano y sus pagos en revisión', async () => {
    servidor();
    render(<RetirosPorPagar idioma="es" />);
    const caja = await screen.findByTestId('agente-en-mano');
    expect(caja.textContent).toContain('Dinero de Divoox en tu mano');
    expect(caja.textContent).toContain('$130.00');
    expect(screen.getByTestId('resumen-retiros').textContent).toContain('$20.00');
    expect(screen.getByText(/69 h/)).toBeTruthy();
    expect(caja.textContent).toContain('1 pago tuyo está en revisión.');
  });

  it('muestra el retiro con sus datos y sin captura no deja marcarlo pagado', async () => {
    servidor();
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    expect(screen.getByText(/2026-12-07/)).toBeTruthy();
    expect(screen.getByText('V-12345678')).toBeTruthy();
    expect(screen.getByText('0414-0000001')).toBeTruthy();
    expect(screen.getByText('$20.00')).toBeTruthy();
    expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', true);
    expect(screen.getByTestId('agente-retiro-falta').textContent).toContain(
      'Adjunta la captura del pago',
    );
  });

  it('sugiere referencia y monto sin pagar y permite corregirlos', async () => {
    const pedidos = servidor();
    vi.spyOn(lector, 'leerComprobanteWeb').mockResolvedValue({
      referencia: '00012345',
      centavos: 1000000,
      moneda: 'VES',
    });
    render(<RetirosPorPagar idioma="es" />);
    await userEvent.upload(
      await screen.findByTestId('agente-retiro-subir'),
      new File(['imagen'], 'pago.jpg', { type: 'image/jpeg' }),
    );
    const ref = await screen.findByDisplayValue('00012345');
    expect(screen.getByTestId('agente-retiro-monto')).toHaveProperty('value', '10000.00');
    await userEvent.clear(ref);
    await userEvent.type(ref, '987654');
    expect(pedidos.some((p) => p.ruta.endsWith('/pay'))).toBe(false);
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.ruta.endsWith('/pay'))?.cuerpo).toMatchObject({
        referencia: '987654',
        montoCaptura: 1000000,
      }),
    );
  });

  it('con la captura subida se habilita y se marca pagado con ella', async () => {
    const pedidos = servidor();
    render(<RetirosPorPagar idioma="es" />);
    await screen.findByText('Carlos Ejemplo');
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('agente-retiro-subir'), archivo);
    // C-CAJA-GERENTE: sin el monto que dice la captura tampoco se marca pagado.
    await waitFor(() => expect(screen.queryByTestId('agente-retiro-falta')).toBeNull());
    expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', true);
    await userEvent.type(screen.getByTestId('agente-retiro-monto'), '7.300,50');
    await waitFor(() =>
      expect(screen.getByTestId('agente-retiro-pagar')).toHaveProperty('disabled', false),
    );
    await userEvent.click(screen.getByTestId('agente-retiro-pagar'));
    await waitFor(() =>
      expect(pedidos.some((p) => p.ruta === '/datos/agent/withdrawals/r1/pay')).toBe(true),
    );
    const pago = pedidos.find((p) => p.ruta === '/datos/agent/withdrawals/r1/pay');
    expect(pago?.cuerpo).toMatchObject({ captura: 'foto:retiro-pm/r1/abc', montoCaptura: 730_050 });
  });
});
