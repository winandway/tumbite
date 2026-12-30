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

  // C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, Novi: 50 minutos sin internet): con el tope lleno ya no
  // se sueltan los más viejos (el viaje perdía su principio); se adelgazan y el camino queda entero.
  it('con el tope lleno adelgaza los puntos viejos y conserva el viaje entero, del primero al último', () => {
    const c = colaPuntos(10);
    for (let k = 0; k < 40; k++) c.agregar(punto(k));
    const lats = c.lote(50, 2_000_000).map((p) => p.lat);
    expect(lats.length).toBeLessThanOrEqual(10);
    expect(lats[0]).toBe(10);
    expect(lats.at(-1)).toBe(10.039);
    expect([...lats].sort((a, b) => a - b)).toEqual(lats);
  });

  it('al leer lo guardado también respeta el tope sin perder el principio', () => {
    const a = colaPuntos(500);
    for (let k = 0; k < 40; k++) a.agregar(punto(k));
    const b = colaPuntos(10);
    b.cargar(a.serializar());
    const lats = b.lote(50, 2_000_000).map((p) => p.lat);
    expect(lats.length).toBeLessThanOrEqual(10);
    expect(lats[0]).toBe(10);
    expect(lats.at(-1)).toBe(10.039);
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

  it('recupera los viajes en orden, sin añadir el identificador dentro de las coordenadas', () => {
    const c = colaPuntos();
    c.agregar({ ...punto(1), viajeId: 'viaje-uno' });
    c.agregar({ ...punto(2), viajeId: 'viaje-uno' });
    c.agregar(punto(3));
    c.agregar({ ...punto(4), viajeId: 'viaje-dos' });
    c.agregar({ ...punto(5), viajeId: 'viaje-uno' });
    const recargada = colaPuntos();
    recargada.cargar(c.serializar());
    expect(recargada.tomarLote().viajeId).toBe('viaje-uno');
    expect(recargada.lote()).toHaveLength(2);
    const grupos = recargada.tomarLotes();
    const recibido = grupos.next().value!;
    expect(recibido.puntos.some((p) => 'viajeId' in p)).toBe(false);
    recibido.soltar();
    recargada.agregar(punto(6));
    const faltan = Array.from(grupos);
    expect(faltan.map((l) => l.viajeId)).toEqual([null, 'viaje-dos', 'viaje-uno']);
    for (const l of faltan) l.soltar();
    expect(recargada.tamano()).toBe(1);
    expect(recargada.lote()[0]!.lat).toBe(punto(6).lat);
  });
});

describe('C-PASO-GUARDADO-ANTES: dos envíos cruzados no se llevan puntos sin mandar', () => {
  it('el lote que contesta tarde suelta solo lo suyo', () => {
    const c = colaPuntos();
    const punto = (lat: number) => ({ lat, lng: 1 }) as never;
    [1, 2, 3].forEach((n) => c.agregar(punto(n)));
    const a = c.tomarLote();
    const b = c.tomarLote();
    [4, 5, 6].forEach((n) => c.agregar(punto(n)));
    b.soltar();
    a.soltar();
    expect(c.lote().map((p) => p.lat)).toEqual([4, 5, 6]);
  });
});
