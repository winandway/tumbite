// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026) — países donde el Gerente paga el retiro (hoy Venezuela). La
 * pantalla de verdad, con las piezas de React Native cambiadas por las del navegador: lo que dice al
 * conductor cuando su retiro ya se cerró, y cuando los datos que propone son los que le devolvieron.
 */
type P = Record<string, unknown> & { children?: ReactNode };
vi.mock('react-native', () => {
  const caja = (p: P) => createElement('div', { 'data-testid': p.testID }, p.children);
  return {
    View: caja,
    Image: caja,
    Pressable: (p: P) =>
      createElement('button', { 'data-testid': p.testID, onClick: p.onPress }, p.children),
  };
});
vi.mock('@tumbite/movil', () => ({
  C: {},
  AvisoBorrador: () => null,
  alSalirTelefono: () => () => undefined,
  almacenTelefono: { leer: async () => null, guardar: async () => {}, borrar: async () => {} },
  Text: (p: P) =>
    createElement('span', { role: p.accessibilityRole, 'data-testid': p.testID }, p.children),
  Boton: (p: P) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto as string),
  Campo: (p: P) =>
    createElement('input', {
      'aria-label': p.etiqueta,
      value: p.value,
      onChange: (e: { target: { value: string } }) =>
        (p.onChangeText as (x: string) => void)(e.target.value),
    }),
}));
vi.mock('../billetera/Portada', () => ({ Accion: () => null }));
vi.mock('../estadoRed', () => ({ alCambiarRed: () => () => undefined, estaSinRed: () => false }));
import { type Api, ErrorApi } from '@tumbite/compartido';
import { RetiroPagoMovil } from './RetiroPagoMovil';

const DATOS = { banco: '0102', cedula: 'V-123456789', telefono: '0414-0000001' };
const RETIRO = {
  id: 'r1',
  monto: 2_000,
  moneda: 'USD',
  bancoNombre: 'Banco de Venezuela',
  ...DATOS,
  estado: 'pendiente',
  conCaptura: false,
  pagoMontoLocal: null,
  pagadoEn: null,
  creadoEn: '2026-12-25 10:00:00',
};
const ESTADO = {
  disponible: true,
  conGerente: true,
  pais: 'VE',
  moneda: 'USD',
  gerente: 'Gerente de Ejemplo',
  ganancias: 3_000,
  minimo: 100,
  maximo: 3_000,
  tasa: null,
  guardado: null,
  porRevisar: null,
  pendiente: null,
  historial: [],
};
const pantalla = (pedir: (metodo: string) => Promise<unknown>) =>
  render(
    createElement(RetiroPagoMovil, {
      api: { pedir } as unknown as Api,
      idioma: 'es',
      cuenta: 'c1',
    }),
  );

afterEach(cleanup);

describe('C-RETIRO-CORREGIR-DATOS en Driver', () => {
  it.each([409, 404])(
    'si el retiro ya no estaba por pagar (%s), lo dice aunque el formulario se vaya, y no queda abierto',
    async (estado) => {
      const YA = 'Ese retiro ya no está por pagar. No se cambió nada.';
      let pagado = false;
      pantalla(async (metodo) => {
        if (metodo === 'PATCH') {
          pagado = true;
          throw new ErrorApi(YA, estado);
        }
        return pagado
          ? { ...ESTADO, historial: [{ ...RETIRO, estado: 'pagado' }] }
          : { ...ESTADO, pendiente: RETIRO };
      });
      fireEvent.click(await screen.findByTestId('retiro-pm-corregir'));
      fireEvent.change(screen.getByLabelText('Cédula del titular'), {
        target: { value: 'V-12345678' },
      });
      fireEvent.click(screen.getByTestId('retiro-pm-corregir-guardar'));
      await screen.findByTestId('retiro-pm-historial');
      expect(screen.getByRole('alert').textContent).toBe(YA);
      expect(screen.queryByTestId('retiro-pm-corregir-formulario')).toBeNull();
    },
  );

  it('si sigue en proceso al releer, el formulario queda cerrado y el mensaje a la vista', async () => {
    pantalla(async (metodo) => {
      if (metodo === 'PATCH') throw new ErrorApi('Ya no está por pagar.', 409);
      return { ...ESTADO, pendiente: RETIRO };
    });
    fireEvent.click(await screen.findByTestId('retiro-pm-corregir'));
    fireEvent.change(screen.getByLabelText('Cédula del titular'), {
      target: { value: 'V-12345678' },
    });
    fireEvent.click(screen.getByTestId('retiro-pm-corregir-guardar'));
    await waitFor(() => expect(screen.queryByTestId('retiro-pm-corregir-formulario')).toBeNull());
    expect(screen.getByRole('alert').textContent).toBe('Ya no está por pagar.');
    // Al volver a tocar «Corregir mis datos» el aviso viejo se va.
    fireEvent.click(screen.getByTestId('retiro-pm-corregir'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('los datos que le devolvieron salen escritos con el aviso de revisarlos, que se va al cambiarlos', async () => {
    pantalla(async () => ({ ...ESTADO, porRevisar: DATOS }));
    fireEvent.click(await screen.findByTestId('retiro-pm-abrir'));
    const cedula = await screen.findByDisplayValue('V-123456789');
    expect(screen.getByTestId('retiro-pm-revisa').textContent).toContain('Te devolvieron');
    fireEvent.change(cedula, { target: { value: 'V-12345678' } });
    await waitFor(() => expect(screen.queryByTestId('retiro-pm-revisa')).toBeNull());
  });

  it('unos datos sin problema salen escritos, sin aviso', async () => {
    pantalla(async () => ({ ...ESTADO, guardado: DATOS }));
    fireEvent.click(await screen.findByTestId('retiro-pm-abrir'));
    await screen.findByDisplayValue('V-123456789');
    expect(screen.queryByTestId('retiro-pm-revisa')).toBeNull();
  });
});
