import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperAportesGerentes, aCentavos } from './SuperAportesGerentes';

/**
 * C-APORTES-GERENTE (8 dic 2026) en el superadmin: la meta por ciudad con su barra y si va al día; «Anotar
 * aporte» no se guarda sin la captura y lo dice en palabras; con la captura subida se manda con ella.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const CIUDAD = (id: string, ciudad: string) => ({
  id,
  ciudad,
  zonaId: null,
  zonaNombre: null,
  meta: 500_000,
  cuota: 100_000,
  cadaDias: 7,
  desde: '2026-12-07',
  nota: '',
  aportado: 100_000,
  falta: 400_000,
  comprometidoHoy: 100_000,
  atrasado: 0,
  proxima: { fecha: '2026-12-14', acumulado: 200_000 },
  cuotas: [{ fecha: '2026-12-07', acumulado: 100_000, cubierta: true, vencida: true }],
  gastado: 0,
  regalos: 0,
  regalosPersonas: 0,
  usado: 0,
  disponible: 100_000,
});
const FICHA = {
  gerenteId: 'g1',
  nombre: 'Gerente Ejemplo',
  resumen: {
    hoy: '2026-12-08',
    ciudades: [CIUDAD('m1', 'Ciudad Uno'), CIUDAD('m2', 'Ciudad Dos')],
    total: {
      meta: 1_000_000,
      aportado: 200_000,
      falta: 800_000,
      atrasado: 0,
      usado: 0,
      disponible: 200_000,
    },
  },
  aportes: [],
  gastos: [],
  quienPaga: [],
};

function servidor() {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    const esJson = typeof init?.body === 'string';
    pedidos.push({ metodo, ruta, cuerpo: esJson ? JSON.parse(String(init?.body)) : init?.body });
    const datos =
      ruta === '/datos/admin/aportes-gerentes'
        ? {
            gerentes: [
              {
                gerenteId: 'g1',
                nombre: 'Gerente Ejemplo',
                ciudades: ['Ciudad Uno', 'Ciudad Dos'],
              },
            ],
            sinMeta: [],
          }
        : ruta === '/datos/admin/zonas'
          ? { zonas: [] }
          : ruta.endsWith('/captura')
            ? { captura: 'aportes-gerente/abc' }
            : FICHA;
    return new Response(JSON.stringify(datos), {
      status: metodo === 'POST' ? 201 : 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

describe('C-APORTES-GERENTE en el superadmin', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('muestra cada ciudad con su avance y si va al día', async () => {
    servidor();
    render(<SuperAportesGerentes idioma="es" miId="admin-1" />);
    const uno = await screen.findByTestId('aporte-ciudad-Ciudad Uno');
    expect(uno.textContent).toContain('Al día');
    expect(uno.textContent).toContain('$1,000.00');
    expect(screen.getByTestId('aporte-ciudad-Ciudad Dos')).toBeTruthy();
  });

  it('sin captura no deja anotar y lo dice; con la captura subida la manda', async () => {
    const pedidos = servidor();
    render(<SuperAportesGerentes idioma="es" miId="admin-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Anotar aporte' }));
    await userEvent.type(screen.getByLabelText('Monto en dólares'), '2000');
    expect(screen.getByTestId('aporte-guardar')).toHaveProperty('disabled', true);
    expect(screen.getByTestId('aporte-faltan').textContent).toContain('Falta la captura');
    const archivo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pago.jpg', {
      type: 'image/jpeg',
    });
    await userEvent.upload(screen.getByTestId('aporte-subir-captura'), archivo);
    await waitFor(() =>
      expect(screen.getByTestId('aporte-guardar')).toHaveProperty('disabled', false),
    );
    await userEvent.click(screen.getByTestId('aporte-guardar'));
    await waitFor(() =>
      expect(pedidos.some((p) => p.ruta === '/datos/admin/aportes-gerentes/g1/aportes')).toBe(true),
    );
    const anotar = pedidos.find((p) => p.ruta === '/datos/admin/aportes-gerentes/g1/aportes');
    expect(anotar?.cuerpo).toMatchObject({
      monto: 200_000,
      medio: 'usdt',
      captura: 'aportes-gerente/abc',
    });
  });

  it('lee los montos como se escriben en los dos idiomas', () => {
    expect(aCentavos('2000')).toBe(200_000);
    expect(aCentavos('2.000,50')).toBe(200_050);
    expect(aCentavos('2,000.50')).toBe(200_050);
    expect(aCentavos('2.000')).toBe(200_000);
    expect(aCentavos('1.500.000')).toBe(150_000_000);
    expect(aCentavos('12.5')).toBe(1_250);
    expect(aCentavos('0')).toBeNull();
    expect(aCentavos('abc')).toBeNull();
  });
});
