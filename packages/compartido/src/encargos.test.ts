import { describe, expect, it } from 'vitest';
import {
  TOPE_CANCELACIONES_COBRABLES_DIA,
  cargoNoEntregadoJusto,
  esServicioPaquete,
  esquemaEncargo,
} from './viajes';

/** C-ENCARGOS (6 dic 2026): el cargo justo cuando el comercio no entrega la compra. */
const T = {
  cargoCancelacion: 150,
  porKm: 90,
  minimo: 600,
  esperaGratisS: 300,
  porMinutoEspera: 20,
};

describe('C-ENCARGOS', () => {
  it('cobra el camino hasta el comercio con el mínimo de un viaje como piso', () => {
    expect(
      cargoNoEntregadoJusto(T, { kmAlAceptar: 0, segundosEsperando: 0, cobradasHoy: 0 }),
    ).toEqual({ traslado: 600, espera: 0, total: 600 });
    expect(
      cargoNoEntregadoJusto(T, { kmAlAceptar: 10, segundosEsperando: 0, cobradasHoy: 0 }).traslado,
    ).toBe(900);
  });

  it('suma la espera que pasa de la gratis, por minuto empezado', () => {
    expect(
      cargoNoEntregadoJusto(T, { kmAlAceptar: 0, segundosEsperando: 300, cobradasHoy: 0 }).espera,
    ).toBe(0);
    expect(
      cargoNoEntregadoJusto(T, { kmAlAceptar: 0, segundosEsperando: 361, cobradasHoy: 0 }).espera,
    ).toBe(40);
  });

  it('con el tope diario del conductor ya cumplido, no se cobra nada', () => {
    expect(
      cargoNoEntregadoJusto(T, {
        kmAlAceptar: 5,
        segundosEsperando: 900,
        cobradasHoy: TOPE_CANCELACIONES_COBRABLES_DIA,
      }).total,
    ).toBe(0);
  });

  it('Envíos y Encargos son paquetes; Moto y Carro, no', () => {
    expect(['envios', 'encargos', 'moto', 'carro', null].map(esServicioPaquete)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('la casilla «Ya está pagado» es obligatoria y «a nombre de» es opcional', () => {
    const base = { comercio: { nombre: 'Comercio' }, queRetirar: 'Una caja', yaPagado: true };
    expect(esquemaEncargo.safeParse(base).success).toBe(true);
    expect(esquemaEncargo.safeParse({ ...base, yaPagado: false }).success).toBe(false);
    expect(esquemaEncargo.parse(base).fotoEnPuerta).toBe(false);
  });
});
