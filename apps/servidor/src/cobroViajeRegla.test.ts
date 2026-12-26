import { describe, expect, it } from 'vitest';
import { type MedidasViaje, evaluarCobroViaje } from './viajeReal';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR — todos los países: los tres únicos motivos por los que el cobro de un
 * viaje espera al equipo. Cotizado: 6 km y 15 minutos.
 */
const medidas = (m: Partial<MedidasViaje>) =>
  evaluarCobroViaje({
    recorridoM: 6000,
    cotizadaM: 6000,
    duracionS: 900,
    cotizadaS: 900,
    ...m,
  } as MedidasViaje);

describe('Qué cobros de viajes esperan al equipo', () => {
  it('(a) el pasajero dice que no iba, aunque el viaje parezca normal', () => {
    expect(medidas({ pasajeroNoAbordo: true })).toEqual(['pasajero_no_abordo']);
  });

  it('(b) empezó lejos y casi no hubo recorrido, o casi no duró', () => {
    expect(medidas({ inicioLejos: true, recorridoM: 100 })).toEqual(['muy_corto']);
    expect(medidas({ inicioLejos: true, duracionS: 30 })).toEqual(['muy_corto']);
    expect(medidas({ inicioLejos: true, recorridoM: 3000, duracionS: 500 })).toEqual([]);
  });

  it('(c) empezó sin ubicación reciente y fue muy corto; si duró lo normal, se cobra', () => {
    expect(medidas({ inicioSinUbicacion: true, duracionS: 30 })).toEqual(['muy_corto']);
    expect(medidas({ inicioSinUbicacion: true, recorridoM: 0 })).toEqual([]);
  });

  it('empezó en la recogida: un viaje corto o raro se cobra solo', () => {
    expect(medidas({ recorridoM: 50, duracionS: 20 })).toEqual([]);
  });
});
