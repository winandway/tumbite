import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertasCaja, CajaGerente } from './CajaGerente';

/**
 * C-CAJA-GERENTE (8 dic 2026, Richard: «solo vale lo que está en el sistema») — todos los países donde
 * el Gerente paga retiros (hoy Venezuela). La caja de un Gerente en el superadmin: los totales, cada
 * envío y cada pago con su captura, «Sí coincide / No coincide» para lo que está en revisión, subir la
 * captura que le falta a un envío viejo y la descarga en CSV. La alerta del equipo arriba.
 */
const CAJA = {
  totales: {
    enviado: 13_000,
    pagadoValido: 644,
    enRevision: 1_000,
    noCoincide: 0,
    enMano: 12_356,
    enviosSinCaptura: 1,
  },
  esperando: { retiros: 2, monto: 3_000 },
  alerta: true,
  envios: [
    {
      id: 'libro-1',
      fecha: '2026-12-08 00:27:00',
      concepto: 'fondo',
      monto: 13_000,
      bolivares: 4_750_000,
      tasa: 365.38,
      referencia: 'PM-000001',
      conCaptura: false,
      captura: null,
    },
  ],
  pagos: [
    {
      id: 'r-1',
      tipo: 'retiro',
      fecha: '2026-12-07 15:00:00',
      conductor: 'Carlos Ejemplo',
      monto: 1_000,
      moneda: 'USD',
      esperado: 365_000,
      monedaPago: 'VES',
      montoCaptura: 100_000,
      referencia: '123',
      estado: 'revisar',
      captura: '/datos/admin/retiros-pago-movil/r-1/captura',
    },
  ],
};

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor() {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).split('?')[0] ?? '';
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
    llamadas.push({ metodo, ruta, cuerpo });
    const json = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s });
    if (ruta.endsWith('/caja/alertas'))
      return json(200, {
        alertas: [
          {
            agenteId: 'ag-1',
            gerente: 'Gerente Ejemplo',
            zona: 'Zona Uno',
            enMano: 12_356,
            retiros: 2,
            monto: 3_000,
          },
        ],
      });
    if (ruta.endsWith('/caja')) return json(200, CAJA);
    if (ruta.endsWith('/agentes/ag-1/captura')) return json(201, { captura: 'captura-prueba-1' });
    return json(200, { ok: true });
  });
  return llamadas;
}

describe('C-CAJA-GERENTE en el superadmin', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra lo enviado, lo pagado válido, lo que está en revisión y lo que debe tener en la mano', async () => {
    servidor();
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    const totales = await screen.findByTestId('caja-gerente-totales');
    expect(totales.textContent).toContain('Enviado por Divoox');
    expect(totales.textContent).toContain('$130.00');
    expect(totales.textContent).toContain('$6.44');
    expect(totales.textContent).toContain('Debe tener en la mano');
    expect(totales.textContent).toContain('$123.56');
    expect(screen.getByTestId('caja-gerente-alerta').textContent).toContain('2 retiros');
    expect(screen.getByTestId('caja-gerente-faltan').textContent).toContain('1 envío');
    expect(screen.getByTestId('caja-gerente-csv').getAttribute('href')).toBe(
      '/datos/admin/agentes/ag-1/caja?formato=csv',
    );
    const pago = screen.getByTestId('caja-gerente-pago-r-1');
    expect(pago.textContent).toContain('En revisión');
    expect(within(pago).getByRole('link', { name: 'Ver captura' }).getAttribute('href')).toBe(
      '/datos/admin/retiros-pago-movil/r-1/captura',
    );
  });

  it('el equipo revisa la captura y sube la que le falta a un envío', async () => {
    const llamadas = servidor();
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    const pago = await screen.findByTestId('caja-gerente-pago-r-1');
    await userEvent.click(within(pago).getByRole('button', { name: 'Sí coincide' }));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.ruta.endsWith('/retiros-pago-movil/r-1/revision'))?.cuerpo,
      ).toEqual({ resultado: 'ok' }),
    );
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('caja-gerente-subir-libro-1'), archivo);
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.ruta.endsWith('/agentes/ag-1/libro/libro-1/captura'))?.cuerpo,
      ).toEqual({ captura: 'captura-prueba-1' }),
    );
  });

  it('la alerta del equipo dice quién tiene dinero en la mano con retiros esperando', async () => {
    servidor();
    render(<AlertasCaja idioma="es" />);
    expect((await screen.findByTestId('caja-alertas')).textContent).toContain(
      'Gerente Ejemplo (Zona Uno) tiene $123.56 de Divoox en la mano y 2 retiros esperan más de 24 horas.',
    );
  });
});
