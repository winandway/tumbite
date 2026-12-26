import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type CobroViaje, CobrosViajeEnRevision } from './CobrosViajeEnRevision';

// C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo ve y resuelve los cobros de viajes que quedaron en revisión.
const COBRO: CobroViaje = {
  id: 'viaje-ejemplo',
  metodo: 'tarjeta',
  monto: 1947,
  moneda: 'USD',
  motivos: ['pasajero_no_abordo'],
  detalle: 'El pasajero avisó desde su app que no iba en el vehículo.',
  estado: 'pendiente',
  nota: '',
  creadoEn: '2026-12-26 10:00:00',
  partes: { tarjeta: 1947, saldo: 0, regalo: 0, enMano: 0 },
  deudaAnterior: 0,
  rechazoSinTerminar: false,
  yaCobrado: true,
  diasAutorizacion: null,
  pasajeroConfirmo: false,
  cliente: 'Ana',
  conductor: 'Luis',
  resolvio: null,
  ciudad: 'Ciudad Ejemplo',
};

describe('Cobros de viajes en revisión', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el motivo y, al rechazar, manda la nota de ese viaje', async () => {
    const pedidos: { url: string; cuerpo: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      pedidos.push({ url: String(url), cuerpo: JSON.parse(String(init?.body ?? '{}')) });
      return Response.json({ ok: true });
    });
    const alResolver = vi.fn();
    render(
      <CobrosViajeEnRevision
        idioma="es"
        cobros={[COBRO]}
        motivo={(m) => `motivo ${m}`}
        alResolver={alResolver}
      />,
    );
    expect(screen.getByTestId('cobros-viaje-cuenta').textContent).toContain('1 por revisar');
    expect(screen.getByText('motivo pasajero_no_abordo')).toBeTruthy();
    expect(screen.getByText(/se le devuelven \$19\.47 a la tarjeta del pasajero/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nota de la revisión'), {
      target: { value: 'El pasajero no iba' },
    });
    fireEvent.click(screen.getByText('Rechazar el cobro de Luis'));
    await waitFor(() => expect(alResolver).toHaveBeenCalled());
    expect(pedidos).toEqual([
      {
        url: expect.stringContaining('/datos/admin/regalos-divoox/cobros-viaje/viaje-ejemplo'),
        cuerpo: { aprobar: false, nota: 'El pasajero no iba' },
      },
    ]);
  });

  const ver = (cobro: Partial<CobroViaje>, idioma: 'es' | 'en' = 'es') => {
    render(
      <CobrosViajeEnRevision
        idioma={idioma}
        cobros={[{ ...COBRO, yaCobrado: false, ...cobro }]}
        motivo={(m) => m}
        alResolver={vi.fn()}
      />,
    );
    const texto = (id: string) => screen.queryByTestId(id)?.textContent ?? null;
    return {
      pago: texto('cobro-viaje-pago'),
      aprueba: texto('cobro-viaje-si-aprueba'),
      rechaza: texto('cobro-viaje-si-rechaza'),
      dias: texto('cobro-viaje-dias'),
    };
  };

  it('con Saldo Divoox dice Saldo Divoox (nunca «en mano») y a dónde va en cada caso', () => {
    const v = ver({
      metodo: 'saldo',
      monto: 314,
      partes: { tarjeta: 0, saldo: 314, regalo: 0, enMano: 0 },
    });
    expect(v.pago).toBe('Cómo se pagó: Saldo Divoox $3.14.');
    expect(v.aprueba).toContain('el conductor recibe $3.14 del Saldo Divoox');
    expect(v.rechaza).toContain('vuelven $3.14 al Saldo Divoox del pasajero');
    expect(v.rechaza).toContain('la comisión vuelve');
    expect(v.dias).toBeNull();
  });

  it('ya recibido: rechazar lo saca de las ganancias del conductor', () => {
    const v = ver({
      metodo: 'saldo',
      yaCobrado: true,
      partes: { tarjeta: 0, saldo: 314, regalo: 0, enMano: 0 },
    });
    expect(v.aprueba).toContain('se queda con $3.14');
    expect(v.rechaza).toContain('salen de las ganancias del conductor');
  });

  it('mitad saldo y mitad efectivo: cada parte con su nombre', () => {
    const v = ver({
      metodo: 'efectivo',
      partes: { tarjeta: 0, saldo: 100, regalo: 0, enMano: 214 },
    });
    expect(v.pago).toBe('Cómo se pagó: Saldo Divoox $1.00 + Efectivo $2.14.');
    expect(v.rechaza).toContain(
      'los $2.14 que el pasajero le pagó directo al conductor no los mueve',
    );
  });

  it('un rechazo a medias: aprobar queda apagado y dice por qué; una deuda anterior se nombra', () => {
    const v = ver({ rechazoSinTerminar: true, deudaAnterior: 200 });
    expect(screen.getByRole('button', { name: /Aprobar/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Rechazar/ })).toHaveProperty('disabled', false);
    expect(screen.getByTestId('cobro-viaje-sin-terminar').textContent).toContain(
      'ya no se puede aprobar',
    );
    expect(v.aprueba).toBeNull();
    expect(v.rechaza).toContain('la cancelación anterior de $2.00 vuelve a quedar pendiente');
  });

  it('con tarjeta dice cuántos días le quedan a la autorización, en los dos idiomas', () => {
    expect(ver({ diasAutorizacion: 5 }).dias).toBe('Quedan 5 días para cobrar la tarjeta.');
    cleanup();
    expect(ver({ diasAutorizacion: 1 }, 'en').dias).toBe('1 day left to charge the card.');
    cleanup();
    expect(ver({ diasAutorizacion: -1 }).dias).toContain('ya pudo vencer');
  });

  it('en inglés y sin nada pendiente lo dice', () => {
    render(
      <CobrosViajeEnRevision idioma="en" cobros={[]} motivo={(m) => m} alResolver={vi.fn()} />,
    );
    expect(screen.getByText('No trip payments to review.')).toBeTruthy();
  });
});
