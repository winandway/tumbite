import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente, vistaDeEnlace } from './Agente';
import { BilleteraVentas, type Billetera } from './BilleteraVentas';

/**
 * C-VENTA-DOS-MONEDAS, C-BILLETERA-GERENTE y C-ENLACE-BANDEJA (13 dic 2026, Richard por Gerencia).
 */
const YO = {
  nombre: 'Gerente De Ejemplo',
  ciudad: 'Ciudad De Ejemplo',
  servicioActivo: true,
  moneda: 'USD',
  pagaEn: 'USD',
  tasa: { tasa: 400, fecha: '2026-12-13' },
  fondo: 10_000,
  fondoBajo: false,
  deuda: 0,
  pagadoHoy: 0,
  vendidoHoy: 0,
  topePago: 10_000,
  topeDia: 50_000,
  topeVenta: 10_000,
  ventaMinima: 200,
  topeDeuda: 50_000,
  pagosBloqueados: false,
  tienePin: true,
  pais: 'VE',
};

let enviado: Record<string, unknown> | null = null;
function servidor(extra: Record<string, unknown> = {}) {
  enviado = null;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    if (ruta === '/datos/agent/me')
      return new Response(JSON.stringify({ agente: { ...YO, ...extra } }));
    if (ruta === '/datos/agent/drivers/find')
      return new Response(
        JSON.stringify({
          conductor: {
            id: 'c1',
            nombre: 'Conductor De Ejemplo',
            telefonoFinal: '0010',
            conFoto: false,
          },
        }),
      );
    if (ruta === '/datos/agent/businesses') return new Response(JSON.stringify({ comercios: [] }));
    if (ruta === '/datos/agent/sales') {
      enviado = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ error: 'Prueba.' }), { status: 409 });
    }
    return new Response(JSON.stringify({ error: 'No hay datos.' }), { status: 404 });
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-VENTA-DOS-MONEDAS: el Gerente dice en qué moneda le pagaron', () => {
  it('en bolívares muestra el monto exacto a la tasa BCV y lo manda con la venta', async () => {
    servidor();
    render(<Agente ruta="/es/gerente" idioma="es" />);
    await screen.findByTestId('agente-inicio');
    await userEvent.click((await screen.findAllByRole('button', { name: /Vender saldo/ }))[0]!);
    await screen.findByTestId('agente-vender');
    await userEvent.type(screen.getAllByRole('textbox')[0]!, '04140000010');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await screen.findByTestId('agente-venta-limites');
    await userEvent.type(screen.getAllByRole('textbox').at(-1)!, '5');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar la venta' }));
    await userEvent.click(await screen.findByTestId('agente-moneda-VES'));
    expect(screen.getByTestId('agente-confirmar').textContent).toMatch(/2\.000,00/);
    expect(screen.getByTestId('agente-tasa-venta').textContent).toMatch(/Tasa BCV de hoy: 400/);
    await userEvent.type(screen.getByTestId('agente-pin-venta'), '1234');
    await userEvent.click(screen.getByTestId('agente-ya-cobre'));
    await screen.findByText('Prueba.');
    expect(enviado).toMatchObject({ monto: 500, cobradoEn: 'VES' });
  });
});

const usd = (c: number) => 'US' + (c / 100).toFixed(2);

const BILLETERA: Billetera = {
  prepago: false,
  cobrado: { usd: 300, bs: 200_000, usdDeBs: 500, ventas: 2 },
  entregado: { usd: 0, bs: 0, usdDeBs: 0 },
  enSuPoder: { usd: 300, bs: 200_000 },
  debe: 800,
  cuadre: { ventasUsd: 800, libroUsd: 800, cuadra: true, descuadradas: [] },
  movimientos: [
    {
      id: 'v1',
      tipo: 'venta',
      fecha: '2026-12-13 20:00:00',
      persona: 'Conductor De Ejemplo',
      usd: 500,
      moneda: 'VES',
      bs: 200_000,
      tasa: 400,
      medio: 'pago_movil',
      anulada: false,
      referencia: null,
    },
  ],
};

describe('C-BILLETERA-GERENTE: la billetera en dos monedas', () => {
  it('dice lo que tiene en dólares y en bolívares, si cuadra, y cada venta con su medio', () => {
    render(<BilleteraVentas datos={BILLETERA} idioma="es" dinero={usd} />);
    expect(screen.getByTestId('billetera-usd').textContent).toMatch(/US3\.00/);
    expect(screen.getByTestId('billetera-bs').textContent).toMatch(/Bs 2\.000,00/);
    expect(screen.getByTestId('billetera-cuadre').textContent).toBe('Cuadra con el libro.');
    expect(screen.getByTestId('billetera-movimientos').textContent).toMatch(/Pago móvil/);
  });

  it('si no cuadra lo dice', () => {
    render(
      <BilleteraVentas
        datos={{
          ...BILLETERA,
          cuadre: { ...BILLETERA.cuadre, cuadra: false, descuadradas: ['v1'] },
        }}
        idioma="es"
        dinero={usd}
      />,
    );
    expect(screen.getByTestId('billetera-cuadre').textContent).toMatch(
      /^No cuadra con el libro: 1 venta/,
    );
  });
});

describe('C-ENLACE-BANDEJA: el aviso abre la bandeja que toca', () => {
  it('solo las vistas permitidas', () => {
    expect(vistaDeEnlace('?vista=soporte')).toBe('soporte');
    expect(vistaDeEnlace('?vista=recargas')).toBe('recargas');
    expect(vistaDeEnlace('?vista=retiros')).toBe('retiros');
    expect(vistaDeEnlace('?vista=panico&panico=abc')).toBe('panico');
    expect(vistaDeEnlace('?vista=pagar')).toBe('inicio');
    expect(vistaDeEnlace('')).toBe('inicio');
  });
});
