import { describe, expect, it } from 'vitest';
import { CODIGO_VIAJE_NO_ES_TUYO, colaPuntos, esViajeNoEsTuyo } from './colaPuntosGps';

/**
 * C-UN-VIAJE-UN-CONDUCTOR: sin señal, los puntos se guardan (con tope) y viajan juntos al volver,
 * con su edad medida por el reloj del celular. Comprobado en ROJO sin la cola (no existía).
 */
const punto = (k: number) => ({
  lat: 10 + k / 1000,
  lng: -71,
  precision: 5,
  simulada: false,
  recibidaEn: 1_000_000 + k * 5000,
});

describe('C-UN-VIAJE-UN-CONDUCTOR · cola de puntos sin señal', () => {
  it('guarda en orden, manda en lote con la edad de cada punto y suelta lo confirmado', () => {
    const c = colaPuntos();
    for (let k = 0; k < 4; k++) c.agregar(punto(k));
    const lote = c.lote(10, 1_000_000 + 20_000);
    expect(lote.map((p) => p.edadMs)).toEqual([20_000, 15_000, 10_000, 5_000]);
    c.confirmar(3);
    expect(c.tamano()).toBe(1);
  });

  it('con el tope lleno suelta los más viejos', () => {
    const c = colaPuntos(3);
    for (let k = 0; k < 5; k++) c.agregar(punto(k));
    expect(c.lote(10, 2_000_000).map((p) => p.lat)).toEqual([10.002, 10.003, 10.004]);
  });

  it('sobrevive a cerrar la app (se guarda y se vuelve a leer) y no se rompe con basura', () => {
    const a = colaPuntos();
    a.agregar(punto(1));
    const b = colaPuntos();
    b.cargar(a.serializar());
    expect(b.tamano()).toBe(1);
    b.cargar('no es json');
    b.cargar('[{"lat":"x"}]');
    expect(b.tamano()).toBe(1);
  });

  it('reconoce el código de «ya no es tuyo» en la respuesta o en el error de la API', () => {
    expect(esViajeNoEsTuyo({ codigo: CODIGO_VIAJE_NO_ES_TUYO })).toBe(true);
    expect(esViajeNoEsTuyo({ datos: { codigo: CODIGO_VIAJE_NO_ES_TUYO } })).toBe(true);
    expect(esViajeNoEsTuyo({ codigo: 'otro' })).toBe(false);
    expect(esViajeNoEsTuyo(null)).toBe(false);
  });
});
