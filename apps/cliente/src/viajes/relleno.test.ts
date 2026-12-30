import { describe, expect, it } from 'vitest';
import { escritoParaOtro, marcarRelleno, rellenoConVuelta, tomarRelleno } from './relleno';

/** C-MISMA-RUTA: «Cambiar algo» marca Pedir viaje como lleno desde un viaje anterior, por poco tiempo. */
describe('C-MISMA-RUTA: relleno de Pedir viaje', () => {
  it('vale para ese servicio unos segundos y se puede leer dos veces (React monta dos veces)', () => {
    marcarRelleno('carro', 1_000);
    expect(tomarRelleno('moto', 2_000)).toBe(false);
    expect(tomarRelleno('carro', 2_000)).toBe(true);
    expect(tomarRelleno('carro', 3_000)).toBe(true);
    expect(tomarRelleno('carro', 30_000)).toBe(false);
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: pasar de Moto a Carro no pierde nada de lo escrito', () => {
  it('va todo lo del formulario (apartamento, referencias, para quién, hora, saldo…)', () => {
    const v = {
      recogida: 'Calle 1',
      recogidaRef: 'Portón verde',
      destino: 'Calle 2',
      destinoApto: 'Apto 4B',
      destinoRef: 'Frente a la plaza',
      paradas: '[{"direccion":"Farmacia"}]',
      metodo: 'pago_movil',
      usarSaldo: false,
      cuando: '2026-12-31T10:00:00Z',
      tercero: '{"nombre":"Ana"}',
      confianza: 'conductor-de-moto',
      categoria: 'premium',
      algoNuevo: 'también',
    };
    expect(escritoParaOtro(v)).toEqual({ ...v, categoria: 'estandar', confianza: '' });
  });
  it('la ida y vuelta elegida también pasa', () => {
    marcarRelleno('carro', 1000, true);
    expect(rellenoConVuelta('carro', 1000)).toBe(true);
    marcarRelleno('carro', 1000);
    expect(rellenoConVuelta('carro', 1000)).toBe(false);
  });
});
