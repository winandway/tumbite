import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ControlDinero, propinasDeTexto } from './ControlDinero';

describe('C-COMIDA-VENEZUELA: propinas sugeridas del país desde el panel', () => {
  it('lee «0, 5, 10, 15» en puntos base y deja vacío como «las de siempre»', () => {
    expect(propinasDeTexto('0, 5, 10, 15')).toEqual([0, 500, 1000, 1500]);
    expect(propinasDeTexto('0,12.5%,20')).toEqual([0, 1250, 2000]);
    expect(propinasDeTexto('')).toBeNull();
    expect(propinasDeTexto('5')).toBeNull();
    expect(propinasDeTexto('0, 80')).toBeNull();
  });
});

function servidor(estado: { activos: boolean }) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r = url.includes('/admin/retiros')
      ? init?.method === 'PUT'
        ? ((estado.activos = (init.body && JSON.parse(String(init.body)).activos) as boolean),
          { activos: estado.activos })
        : {
            activos: estado.activos,
            apagadosPorVariable: false,
            porEstado: [{ estado: 'enviado', n: 2, monto: 5000 }],
          }
      : url.includes('/admin/liquidaciones/')
        ? { estado: 'capturada' }
        : url.includes('/admin/liquidaciones')
          ? {
              revision: [
                {
                  pedidoId: 'p-revision-1',
                  estado: 'revision',
                  monto: 3400,
                  intentos: 6,
                  error: 'card_declined',
                  entregadoEn: null,
                },
              ],
              atrasadas: [],
              absorbidoSinCobro: [{ mes: '2026-11', moneda: 'USD', pedidos: 2, monto: 4600 }],
            }
          : url.includes('/admin/abonos-fallidos')
            ? {
                abonos: [
                  {
                    id: 'a1',
                    usuarioId: 'u1',
                    nombre: 'Rosa',
                    correo: 'rosa@ejemplo.com',
                    rol: 'restaurante',
                    motivo: 'account_closed',
                    creadoEn: '2026-10-18 10:00:00',
                    resueltoEn: null,
                  },
                ],
              }
            : url.includes('/admin/conciliacion')
              ? {
                  conciliaciones: [
                    {
                      dia: '2026-10-17',
                      pedidos: 3,
                      vendido: 9000,
                      capturado: 9000,
                      devuelto: 0,
                      abonado: 7000,
                      retirado: 0,
                      cuadra: false,
                      detalle: { diferencia: 100 },
                    },
                  ],
                }
              : { ruta: 'control-x' };
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}

describe('control de dinero del superadmin (C-SUPER-DINERO)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra retiros, cobros en revisión, abonos rechazados y la conciliación con su detalle', async () => {
    servidor({ activos: false });
    render(<ControlDinero idioma="es" />);
    expect(await screen.findByText(/Apagados: la app dice/)).toBeInTheDocument();
    expect(screen.getByText('p-revisi')).toBeInTheDocument();
    expect(screen.getByText('card_declined')).toBeInTheDocument();
    expect(screen.getByText('account_closed')).toBeInTheDocument();
    expect(screen.getByText('NO cuadra')).toBeInTheDocument();
    // C-AUTORIZACION-VENCIDA (menor 6): lo que asumió Divoox al cerrar sin cobro, por mes y moneda.
    expect(screen.getByText('Cerradas sin cobro: lo que asumió Divoox')).toBeInTheDocument();
    expect(screen.getByText('2026-11')).toBeInTheDocument();
    expect(screen.getByText('$46.00')).toBeInTheDocument();
    expect(screen.getByText('p-revisi').closest('a')?.getAttribute('href')).toBe(
      '/panel/control-x/orders/p-revision-1',
    );
  });

  it('el interruptor de retiros pide confirmación y llama a la ruta; reintentar y resolver llaman a las suyas', async () => {
    const llamadas = servidor({ activos: false });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ControlDinero idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Encender retiros' }));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.metodo === 'PUT' && l.url.endsWith('/datos/admin/retiros'))?.cuerpo,
      ).toEqual({ activos: true }),
    );
    expect(await screen.findByRole('button', { name: 'Apagar retiros' })).toBeInTheDocument();
    // C-REVISION-EN-TARJETAS: el botón dice el monto y nada sale sin la ventana de confirmación.
    await userEvent.click(screen.getByRole('button', { name: /^Reintentar el cobro de / }));
    expect(llamadas.some((l) => l.url.endsWith('/p-revision-1/reintentar'))).toBe(false);
    await userEvent.click(
      within(screen.getByTestId('confirmar-dinero')).getByRole('button', {
        name: /^Sí, reintentar /,
      }),
    );
    await waitFor(() =>
      expect(
        llamadas.some((l) => l.url.endsWith('/datos/admin/liquidaciones/p-revision-1/reintentar')),
      ).toBe(true),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Marcar resuelto' }));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.url.endsWith('/datos/admin/abonos-fallidos/a1'))?.cuerpo,
      ).toEqual({ resuelto: true }),
    );
  });

  it('si el interruptor se cancela, no llama a nada', async () => {
    const llamadas = servidor({ activos: false });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<ControlDinero idioma="en" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn withdrawals on' }));
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });
});

describe('pruebas de un contracargo (C-DISPUTAS-PRUEBAS)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra los hechos del pedido y los guarda en Stripe como borrador', async () => {
    const llamadas: { url: string; metodo: string }[] = [];
    // Las demás secciones responden como en la prueba de arriba; aquí solo cambian las disputas.
    servidor({ activos: false });
    const resto = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push({ url, metodo: init?.method ?? 'GET' });
      if (!url.includes('/admin/disputas')) return resto(url, init);
      const r = url.endsWith('/pruebas')
        ? init?.method === 'POST'
          ? { ok: true }
          : {
              campos: {
                customer_name: 'Cliente Prueba',
                uncategorized_text: 'Delivered 12 m away.',
              },
            }
        : url.includes('/admin/disputas')
          ? {
              disputas: [
                {
                  id: 'dp_1',
                  pedidoId: 'p-1',
                  cliente: 'Cliente Prueba',
                  monto: 3000,
                  motivo: 'product_not_received',
                  estado: 'needs_response',
                  venceEn: '2026-11-05 00:00:00',
                  creadoEn: '2026-10-29 10:00:00',
                },
              ],
            }
          : {};
      return new Response(JSON.stringify(r), { status: 200 });
    });
    render(<ControlDinero idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Pruebas' }));
    expect(await screen.findByText('Delivered 12 m away.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en Stripe como borrador' }));
    await waitFor(() =>
      expect(
        llamadas.some((l) => l.metodo === 'POST' && l.url.endsWith('/admin/disputas/dp_1/pruebas')),
      ).toBe(true),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/borrador/);
  });
});
