import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type CobroViaje, CobrosViajeEnRevision } from './CobrosViajeEnRevision';

// C-INICIO-IMPOSIBLE-DE-OLVIDAR: el equipo ve y resuelve los cobros de viajes que quedaron en revisión.
const COBRO: CobroViaje = {
  id: 'viaje-ejemplo',
  metodo: 'tarjeta',
  monto: 1947,
  moneda: 'USD',
  motivos: ['inicio_sin_confirmar'],
  detalle: 'Empezó a más de 1 km de la recogida y el pasajero no confirmó que iba en el viaje.',
  estado: 'pendiente',
  nota: '',
  creadoEn: '2026-12-26 10:00:00',
  yaCobrado: true,
  pasajeroConfirmo: false,
  cliente: 'Ana',
  conductor: 'Luis',
  resolvio: null,
  ciudad: 'Ciudad Ejemplo',
};

describe('Cobros de viajes en revisión', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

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
    expect(screen.getByText('motivo inicio_sin_confirmar')).toBeTruthy();
    expect(screen.getByText(/si rechazas, se le devuelve el dinero/)).toBeTruthy();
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

  it('en inglés y sin nada pendiente lo dice', () => {
    render(
      <CobrosViajeEnRevision idioma="en" cobros={[]} motivo={(m) => m} alResolver={vi.fn()} />,
    );
    expect(screen.getByText('No trip payments to review.')).toBeTruthy();
  });
});
