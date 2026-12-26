import { describe, expect, it } from 'vitest';
import { lineaVigente } from './useLineaDelViaje';
import {
  SALIDA_DE_LINEA_M,
  carroEnElMapa,
  debeEncuadrar,
  debePedirLinea,
  lineaDelPasajero,
  lineaPorDelante,
} from './rutaPasajero';

/**
 * C-MAPA-DEL-PASAJERO (26 dic 2026) — todos los países. Ejemplo de Novi, Michigan: una línea en «L»
 * (al norte por una avenida y luego al este), como la de la prueba de Richard.
 */
const A = { lat: 42.48, lng: -83.475 };
const ESQUINA = { lat: 42.49, lng: -83.475 };
const B = { lat: 42.49, lng: -83.46 };
const LINEA = [A, ESQUINA, B];

describe('C-MAPA-DEL-PASAJERO · la línea que ve el pasajero', () => {
  it('sin línea del servidor no se pinta nada: nunca una recta entre los pines', () => {
    expect(lineaDelPasajero({ mapaDeGoogle: true, linea: null, carro: A })).toBeNull();
    expect(lineaDelPasajero({ mapaDeGoogle: true, linea: [], carro: A })).toBeNull();
    expect(lineaDelPasajero({ mapaDeGoogle: true, linea: [A], carro: A })).toBeNull();
  });

  it('en iPhone con el mapa de Apple no va la línea de Google', () => {
    expect(lineaDelPasajero({ mapaDeGoogle: false, linea: LINEA, carro: A })).toBeNull();
    expect(lineaDelPasajero({ mapaDeGoogle: true, linea: LINEA, carro: A })).not.toBeNull();
  });

  it('sin señal del conductor no se presenta una ruta como si fuera en vivo', () => {
    expect(
      lineaDelPasajero({ mapaDeGoogle: true, linea: LINEA, carro: A, sinSenal: true }),
    ).toBeNull();
  });

  it('se borra lo ya recorrido: la línea empieza donde va el carro', () => {
    const carro = { lat: 42.485, lng: -83.4751 };
    const resto = lineaPorDelante(LINEA, carro);
    expect(resto).toHaveLength(3);
    expect(resto?.[0]?.lat).toBeCloseTo(42.485, 4);
    expect(resto?.[0]?.lng).toBeCloseTo(-83.475, 4);
    expect(resto?.slice(1)).toEqual([ESQUINA, B]);
    // Ya dobló la esquina: solo queda el último tramo.
    const despues = lineaPorDelante(LINEA, { lat: 42.4901, lng: -83.47 });
    expect(despues).toHaveLength(2);
    expect(despues?.[1]).toEqual(B);
  });

  it(`si el carro se salió más de ${SALIDA_DE_LINEA_M} m de la línea, se oculta`, () => {
    expect(lineaPorDelante(LINEA, { lat: 42.485, lng: -83.47 })).toBeNull();
    expect(lineaPorDelante(LINEA, { lat: 42.485, lng: -83.4755 })).not.toBeNull();
  });

  it('sin saber dónde está el carro, no hay línea', () => {
    expect(lineaPorDelante(LINEA, null)).toBeNull();
  });
});

describe('C-MAPA-DEL-PASAJERO · el carro va encajado en la calle', () => {
  it('con línea, el carro se pinta sobre ella; sin línea, donde dice el GPS', () => {
    const gps = { lat: 42.485, lng: -83.4753 };
    const linea = lineaPorDelante(LINEA, gps);
    const pintado = carroEnElMapa(gps, linea);
    expect(pintado?.lng).toBeCloseTo(-83.475, 5);
    expect(pintado?.lat).toBeCloseTo(42.485, 4);
    expect(carroEnElMapa(gps, null)).toEqual(gps);
    expect(carroEnElMapa(null, null)).toBeNull();
  });
});

describe('C-MAPA-DEL-PASAJERO · la cámara respeta a la persona', () => {
  it('encuadra al abrir y al cambiar de etapa, aunque la persona haya movido el mapa', () => {
    expect(debeEncuadrar({ etapa: 'recogida', etapaEncuadrada: null, laMovio: false })).toBe(true);
    expect(debeEncuadrar({ etapa: 'destino', etapaEncuadrada: 'recogida', laMovio: true })).toBe(
      true,
    );
  });

  it('si la movió, las ubicaciones nuevas no la mueven; «Volver a centrar» la suelta', () => {
    const base = { etapa: 'destino', etapaEncuadrada: 'destino' };
    expect(debeEncuadrar({ ...base, laMovio: true })).toBe(false);
    expect(debeEncuadrar({ ...base, laMovio: false })).toBe(true);
  });
});

describe('C-MAPA-DEL-PASAJERO · qué línea se muestra', () => {
  const guardada = { etapa: 'recogida' as const, puntos: LINEA };
  it('mientras llega la línea nueva de la misma etapa se sigue viendo la anterior (sin parpadeo)', () => {
    expect(lineaVigente(2000, 'recogida', guardada)).toBe(LINEA);
  });
  it('la línea de otra etapa nunca se muestra, ni sin marca', () => {
    expect(lineaVigente(2000, 'destino', guardada)).toBeNull();
    expect(lineaVigente(null, 'recogida', guardada)).toBeNull();
    expect(lineaVigente(2000, null, guardada)).toBeNull();
    expect(lineaVigente(2000, 'recogida', null)).toBeNull();
  });
});

describe('C-MAPA-DEL-PASAJERO · la línea se pide solo cuando cambia', () => {
  it('con la misma marca no se vuelve a pedir; sin marca, tampoco', () => {
    expect(debePedirLinea(1000, null)).toBe(true);
    expect(debePedirLinea(1000, 1000)).toBe(false);
    expect(debePedirLinea(2000, 1000)).toBe(true);
    expect(debePedirLinea(null, 1000)).toBe(false);
    expect(debePedirLinea(undefined, null)).toBe(false);
  });
});
