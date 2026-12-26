import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SuperRetirosPagoMovil } from './SuperRetirosPagoMovil';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('C-RETIRO-CORREGIR-DATOS: el equipo ve que se corrigió o se devolvió, y quién', async () => {
  const antes = { banco: 'Banco de Venezuela', cedula: 'V-123456789', telefono: '0414-0000001' };
  const c = { nombre: 'Gerente Ejemplo', cuando: '2026-12-25 10:00:00', antes };
  vi.stubGlobal('fetch', async () =>
    Response.json({
      retiros: [
        {
          id: 'r1',
          monto: 2_000,
          moneda: 'USD',
          pais: 'VE',
          ...antes,
          bancoNombre: antes.banco,
          estado: 'anulado',
          conCaptura: false,
          referencia: '',
          motivo: 'Cédula equivocada',
          creadoEn: '2026-12-25 09:00:00',
          horas: 1,
          atrasado: false,
          conductor: 'Carlos Ejemplo',
          gerente: 'Gerente Ejemplo',
          cambios: [
            {
              ...c,
              accion: 'devuelto',
              por: 'gerente',
              motivo: 'Cédula equivocada',
              despues: antes,
            },
            {
              ...c,
              accion: 'corregido',
              por: 'conductor',
              nombre: 'Carlos Ejemplo',
              motivo: '',
              despues: { ...antes, cedula: 'V-12345678' },
            },
          ],
        },
      ],
    }),
  );
  render(<SuperRetirosPagoMovil idioma="es" />);
  expect((await screen.findByTestId('cambio-retiro-devuelto')).textContent).toContain(
    'Gerente Ejemplo (Gerente de Zona)',
  );
  expect(screen.getByTestId('cambio-retiro-corregido').textContent).toContain(
    'Carlos Ejemplo (el conductor)',
  );
});
