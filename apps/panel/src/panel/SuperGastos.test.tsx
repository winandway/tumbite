import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type RespuestaGastos, type Resumen, SuperGastos, usd } from './SuperGastos';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard): la sección «Gastos». Cuatro periodos con su total, el detalle
 * en palabras (nunca un código crudo), lo que sale gratis, el cuadre contra la factura real y las
 * tarifas editables con su borrador. Solo calcula: no hay ningún tope ni botón para frenar envíos.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const resumen = (total: number, extra: Partial<Resumen> = {}): Resumen => ({
  desde: '2026-12-01 00:00:00',
  hasta: '2026-12-02 18:00:00',
  totalUsd: total,
  fijosUsd: 0,
  porCanal: { whatsapp: total, sms: 0, correo: 0, push: 0, ia: 0 },
  lineas: [],
  ...extra,
});

const DATOS: RespuestaGastos = {
  tarifas: {
    actualizadas: '2026-12-02',
    whatsapp: {
      vigentesDesde: '2026-10-01',
      fuente: 'https://developers.facebook.com/docs/whatsapp/pricing',
      servicioGratisMes: 1000,
      mercados: { 'Rest of Latin America': [0.074, 0.0113, 0.0113, null, 0.0113] },
    },
    sms: { twilio: { US: 0.0123, '*': 0.09 } },
    correoUsd: 0,
    pushUsd: 0,
    fijos: [{ id: 'metricool', nombre: 'Metricool', usd: 25, cada: 'mes' }],
    inicioFactura: '2026-12-02',
    facturas: [
      {
        id: 'whatsapp-2026-11',
        proveedor: 'whatsapp',
        desde: '2026-11-22',
        hasta: '2026-12-01',
        usd: 1.19,
        nota: 'Tarjeta terminada en 9811',
      },
    ],
  },
  periodos: {
    hoy: resumen(0.0226),
    semana: resumen(0.5),
    mes: resumen(1.2, {
      lineas: [
        {
          canal: 'whatsapp',
          categoria: 'autenticacion',
          donde: 'Rest of Latin America',
          cantidad: 100,
          sinConfirmar: 3,
          tarifaUsd: 0.0113,
          usd: 1.13,
        },
        {
          canal: 'whatsapp',
          categoria: 'servicio_gratis',
          donde: 'Rest of Latin America',
          cantidad: 40,
          sinConfirmar: 0,
          tarifaUsd: 0,
          usd: 0,
        },
      ],
    }),
    factura: resumen(0.0226),
  },
  cuadres: [
    {
      id: 'whatsapp-2026-11',
      proveedor: 'whatsapp',
      desde: '2026-11-22',
      hasta: '2026-12-01',
      usd: 1.19,
      nota: 'Tarjeta terminada en 9811',
      calculadoUsd: 1.13,
      diferenciaUsd: 0.06,
      mensajes: 100,
      sinConfirmar: 3,
      lineas: [],
    },
  ],
};

function servidor(datos: RespuestaGastos = DATOS) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : null;
    llamadas.push({ metodo, url: String(url), cuerpo });
    if (metodo === 'PUT') return Response.json({ tarifas: cuerpo });
    return Response.json(datos);
  });
  return llamadas;
}

describe('C-GASTOS-ENVIOS · «Gastos»', () => {
  it('muestra hoy, la semana, el mes y el periodo de factura, y el detalle del mes en palabras', async () => {
    servidor();
    render(<SuperGastos idioma="es" />);
    expect(await screen.findByTestId('gastos-total-hoy')).toBeTruthy();
    expect(screen.getByTestId('gastos-total-mes').textContent).toBe(usd(1.2, 'es'));
    expect(screen.getByText('Periodo de factura')).toBeTruthy();
    const detalle = screen.getByTestId('gastos-detalle');
    expect(within(detalle).getByText(/Código de verificación \(autenticación\)/)).toBeTruthy();
    expect(within(detalle).getByText(/3 sin confirmar entrega/)).toBeTruthy();
    expect(within(detalle).queryByText('autenticacion')).toBeNull();
    // Solo calcula: no hay topes ni nada que frene un envío.
    expect(screen.getByText(/esta pantalla no frena ningún mensaje/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /frenar|pausar|bloquear/i })).toBeNull();
  });

  it('C-GASTOS-TODOS-LOS-ESTADOS: si falta un estado lo dice arriba y en cada total, nunca un total a medias', async () => {
    servidor({ ...DATOS, estados: ['Carabobo'], faltan: ['Carabobo'] });
    render(<SuperGastos idioma="es" />);
    const aviso = await screen.findByTestId('gastos-faltan');
    expect(aviso.textContent).toMatch(/^Sin Carabobo todavía/);
    expect(screen.getAllByText('Sin Carabobo')).toHaveLength(4);
  });

  it('C-GASTOS-TODOS-LOS-ESTADOS: con todo sumado, dice qué bases suma y no avisa nada', async () => {
    servidor({ ...DATOS, estados: ['Carabobo'], faltan: [] });
    render(<SuperGastos idioma="en" />);
    expect(await screen.findByText('Adds up the central database and Carabobo.')).toBeTruthy();
    expect(screen.queryByTestId('gastos-faltan')).toBeNull();
    expect(screen.queryByText(/Without Carabobo/)).toBeNull();
  });

  it('dice lo que sale gratis y cuadra contra la factura real de WhatsApp', async () => {
    servidor();
    render(<SuperGastos idioma="es" />);
    const gratis = await screen.findByTestId('gastos-gratis');
    expect(within(gratis).getByText(/nunca se cobra/)).toBeTruthy();
    expect(within(gratis).getByText(/40 · Respuesta de soporte \(servicio, gratis\)/)).toBeTruthy();
    const cuadre = screen.getByTestId('gastos-cuadre');
    expect(
      within(cuadre).getByText(/del 22 nov[^:]* al 1 dic[^:]*: factura 1,19 USD/),
    ).toBeTruthy();
    expect(within(cuadre).getByText(/Tarjeta terminada en 9811/)).toBeTruthy();
    expect(within(cuadre).getByText(/Diferencia: 0,060 USD/)).toBeTruthy();
  });

  it('las tarifas se editan con su borrador y se guardan', async () => {
    const llamadas = servidor();
    const u = userEvent.setup();
    render(<SuperGastos idioma="es" />);
    await u.click(await screen.findByText('Tarifas, fijos y facturas'));
    const casilla = screen.getByLabelText('Rest of Latin America Utilidad');
    await u.clear(casilla);
    await u.type(casilla, '0.02');
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    await u.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    const put = llamadas.find((l) => l.metodo === 'PUT')!.cuerpo as RespuestaGastos['tarifas'];
    expect(put.whatsapp.mercados['Rest of Latin America']?.[1]).toBe(0.02);
    expect(await screen.findByText('Guardado.')).toBeTruthy();
  });

  // C-GASTOS-META-OFICIAL (3 dic 2026): lo oficial de Meta al lado de lo anotado, con aviso si difieren.
  it('muestra lo que cobró Meta al lado de lo anotado y avisa cuando no coincide', async () => {
    const lineas = [
      { categoria: 'autenticacion', tipo: 'cobrado', pais: 'VE', cantidad: 46, usd: 0.5198 },
      { categoria: 'servicio', tipo: 'gratis_servicio', pais: 'US', cantidad: 16, usd: 0 },
    ];
    servidor({
      ...DATOS,
      periodos: {
        ...DATOS.periodos,
        mes: {
          ...DATOS.periodos.mes,
          segunMeta: { ok: true, usd: 1.5, cobrados: 46, gratis: 16, lineas },
        },
      },
      cuadres: [
        {
          ...DATOS.cuadres[0]!,
          segunMeta: { ok: true, usd: 1.2013, cobrados: 114, gratis: 37, lineas },
        },
      ],
    });
    render(<SuperGastos idioma="es" />);
    const meta = await screen.findByTestId('gastos-segun-meta');
    expect(
      within(meta).getByText(/Meta cobró 1,50 USD por 46 mensajes entregados; 16 salieron gratis/),
    ).toBeTruthy();
    expect(within(meta).getByRole('alert').textContent).toMatch(
      /No coincide: Meta cobró 1,50 USD y Divoox anotó 1,20 USD/,
    );
    expect(within(meta).getByText('Gratis (respuesta en 24 horas)')).toBeTruthy();
    expect(within(meta).queryByText('gratis_servicio')).toBeNull();
    expect(screen.getByTestId('gastos-cuadre-meta').textContent).toMatch(
      /Según Meta, en esos mismos días: 1,20 USD/,
    );
  });

  it('cuando coincide lo dice en verde, y sin conexión con Meta lo explica sin romper la pantalla', async () => {
    servidor({
      ...DATOS,
      periodos: {
        ...DATOS.periodos,
        mes: {
          ...DATOS.periodos.mes,
          segunMeta: { ok: true, usd: 1.2, cobrados: 100, gratis: 0, lineas: [] },
        },
        hoy: { ...DATOS.periodos.hoy, segunMeta: { ok: false, motivo: 'sin_conexion' } },
      },
    });
    const u = userEvent.setup();
    render(<SuperGastos idioma="es" />);
    expect((await screen.findByTestId('gastos-meta-aviso')).textContent).toBe(
      'Coincide con lo que anotó Divoox.',
    );
    await u.click(screen.getByRole('button', { name: /^Hoy/ }));
    expect(await screen.findByText(/Sin conexión con Meta/)).toBeTruthy();
  });
});
