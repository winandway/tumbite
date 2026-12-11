import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Billetera } from './Billetera';

/**
 * C-COMISION-ZONA-FIJA (Richard, 9 dic 2026) — Venezuela. En El Vigía, Aragua y Carabobo el comercio
 * ve «Tu comisión: 15 %» desde el primer día, sin «tres meses», sin «13 %» y sin fecha de cambio.
 */
const usuario = {
  id: 'u1',
  nombre: 'Rosa',
  correo: 'rosa@ejemplo.com',
  rol: 'restaurante' as const,
  idioma: 'es' as const,
};

function servidor(comision: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url);
    if (u.includes('/datos/restaurante/resumen'))
      return new Response(JSON.stringify({ comision }), { status: 200 });
    if (u.includes('/datos/billetera'))
      return new Response(
        JSON.stringify({ saldo: 0, movimientos: [], cuentaConectada: true, retirosEnProceso: [] }),
        { status: 200 },
      );
    return new Response(JSON.stringify({}), { status: 200 });
  });
}

describe('C-COMISION-ZONA-FIJA · «Tu comisión» del comercio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('(es) zona fija: 15 % desde el primer día, sin tres meses ni 13 %', async () => {
    servidor({ pb: 1500, etapa: 'fija', cambiaEn: null });
    render(<Billetera usuario={usuario} idioma="es" />);
    const tarjeta = await screen.findByTestId('tu-comision');
    expect(tarjeta).toHaveTextContent(/Tu comisión: 15 %/);
    expect(tarjeta).toHaveTextContent(/el mismo desde tu primer día/);
    expect(tarjeta).not.toHaveTextContent(/13 %|10 %|tres meses|3 %/);
  });

  it('(en) flat zone: 15% from day one, no three months or 13%', async () => {
    servidor({ pb: 1500, etapa: 'fija', cambiaEn: null });
    render(<Billetera usuario={{ ...usuario, idioma: 'en' }} idioma="en" />);
    const tarjeta = await screen.findByTestId('tu-comision');
    expect(tarjeta).toHaveTextContent(/Your commission: 15%/);
    expect(tarjeta).not.toHaveTextContent(/13%|10%|three months|3%/);
  });
});
