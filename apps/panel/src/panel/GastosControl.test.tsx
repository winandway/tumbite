import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ControlGastos, GastosControl } from './GastosControl';
import { type Tarifas, normalizar } from './SuperGastos';

/** C-GASTOS-CONECTADOS (1 ene 2027, todos los países): la primera parte de «Gastos». Cifras inventadas. */
afterEach(() => vi.unstubAllGlobals());

const fila = { tipo: 'proveedor', hoyUsd: null, pagoRechazado: false } as const;
const CONTROL: ControlGastos = {
  mes: '2027-03',
  totalUsd: 42.5,
  estimadoUsd: 10,
  sinDato: ['fal'],
  filas: [
    {
      ...fila,
      id: 'whatsapp',
      estado: 'ok',
      fuente: 'oficial',
      mesUsd: 30,
      topeUsd: 35,
      tarjeta: '0000',
      leidoEn: '2027-03-10T15:00:00.000Z',
    },
    {
      ...fila,
      id: 'google_cloud',
      estado: 'falta_permiso',
      fuente: 'estimacion',
      mesUsd: 10,
      mapas: [{ tipo: 'llegada', cantidad: 6000, gratis: 5000, usd: 10 }],
    },
    {
      ...fila,
      id: 'plan',
      nombre: 'Plan de ejemplo',
      tipo: 'fijo',
      estado: 'anotado',
      fuente: 'anotado',
      mesUsd: 2.5,
      pagoRechazado: true,
      proximo: { fecha: '2027-03-12', usd: 2.5 },
    },
    { ...fila, id: 'fal', estado: 'falta_permiso', fuente: 'oficial', mesUsd: null },
  ],
  atencion: [
    { tipo: 'rechazado', id: 'plan', nombre: 'Plan de ejemplo', usd: 2.5 },
    { tipo: 'tope', id: 'whatsapp', nivel: 80, usd: 30, contraUsd: 35 },
  ],
};

describe('C-GASTOS-CONECTADOS · la pantalla', () => {
  it('el total va en rojo y dice a quién le falta sumar; lo que no se sabe nunca es cero', () => {
    render(<GastosControl control={CONTROL} idioma="es" />);
    const total = screen.getByTestId('gastos-control-total');
    expect(total.textContent).toBe('$42,50');
    expect(total.className).toMatch(/gastos-total/);
    expect(screen.getByTestId('gastos-sin-dato').textContent).toMatch(/Falta sumar: fal\./);
    const fal = screen.getByText('fal').closest('tr')!;
    expect(within(fal).getByText('Sin dato')).toBeTruthy();
    expect(within(fal).queryByText(/\$0/)).toBeNull();
  });

  it('atención, próximos cobros y mapas en palabras, con la estimación dicha como estimación', () => {
    render(<GastosControl control={CONTROL} idioma="es" />);
    const atencion = screen.getByTestId('gastos-atencion');
    expect(within(atencion).getByText('Pago rechazado')).toBeTruthy();
    expect(within(atencion).getByText(/80 % de su tope: van \$30,00 de \$35,00/)).toBeTruthy();
    expect(within(screen.getByTestId('gastos-proximos')).getByText('Plan de ejemplo')).toBeTruthy();
    expect(screen.getByText('Estimación con la tarifa oficial')).toBeTruthy();
    expect(screen.getByTestId('gastos-mapas').textContent).toMatch(/puede ser mayor/);
    expect(screen.queryByText(/falta_permiso|google_cloud/)).toBeNull();
  });

  it('filtra lo que falta por conectar, también en inglés', async () => {
    render(<GastosControl control={CONTROL} idioma="en" />);
    await userEvent.click(screen.getByRole('button', { name: 'To connect (2)' }));
    const filas = within(screen.getByTestId('gastos-proveedores')).getAllByRole('row').slice(1);
    expect(filas.map((f) => f.getAttribute('data-proveedor'))).toEqual(['google_cloud', 'fal']);
  });

  it('una casilla vacía no se guarda como tope cero', () => {
    const t = normalizar({
      whatsapp: { mercados: {}, servicioGratisMes: 0 },
      sms: {},
      facturas: [],
      fijos: [{ id: 'a', nombre: 'A', usd: 1, cada: 'mes', topeUsd: '' as never, tarjeta: ' ' }],
      proveedores: { fal: { topeUsd: '40' as never, saldoMinimoUsd: '' as never } },
    } as unknown as Tarifas);
    expect(JSON.parse(JSON.stringify(t.fijos[0]))).toEqual({
      id: 'a',
      nombre: 'A',
      usd: 1,
      cada: 'mes',
    });
    expect(JSON.parse(JSON.stringify(t.proveedores))).toEqual({ fal: { topeUsd: 40 } });
  });
});
