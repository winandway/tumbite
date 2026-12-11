import { describe, expect, it } from 'vitest';
import {
  MOTORRATON,
  ayudaMotorraton,
  esMotorraton,
  muestraMotorraton,
  nombreMotorraton,
  nombreTipoVehiculo,
} from './motorraton';
import { perfilPasajeros } from './perfilPasajeros';
import * as indice from './index';

/**
 * C-MOTORRATON (9 dic 2026, orden de Richard por Gerencia) — Venezuela. Las motos pequeñas tipo
 * scooter («motorratón») se registran como una moto más: reciben viajes de Moto y envíos chicos.
 */
describe('Motorratón (C-MOTORRATON)', () => {
  it('es una moto con su marca «motorraton» (sin tocar el tipo de la tabla)', () => {
    expect(MOTORRATON).toBe('motorraton');
    expect(esMotorraton({ tipo: 'moto', carroceria: 'motorraton' })).toBe(true);
    expect(esMotorraton({ tipo: 'moto', carroceria: 'auto' })).toBe(false);
    expect(esMotorraton({ tipo: 'moto', carroceria: null })).toBe(false);
    // Solo una moto puede ser motorratón.
    expect(esMotorraton({ tipo: 'carro', carroceria: 'motorraton' })).toBe(false);
    expect(esMotorraton({ tipo: 'scooter', carroceria: 'motorraton' })).toBe(false);
  });

  it('su nombre: «Motorratón» en español y «Scooter / small motorcycle» en inglés', () => {
    expect(nombreMotorraton('es')).toBe('Motorratón');
    expect(nombreMotorraton('en')).toBe('Scooter / small motorcycle');
    expect(ayudaMotorraton('es')).toMatch(/scooter/i);
    expect(ayudaMotorraton('en')).toMatch(/scooter/i);
  });

  it('el nombre visible del vehículo: la moto, el motorratón y el carro con su carrocería', () => {
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motorraton' }, 'es')).toBe('Motorratón');
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'auto' }, 'es')).toBe('Moto');
    expect(nombreTipoVehiculo({ tipo: 'moto' }, 'en')).toBe('Motorbike');
    expect(nombreTipoVehiculo({ tipo: 'carro', carroceria: 'camioneta' }, 'es')).toBe(
      'Camioneta de pasajeros',
    );
    expect(nombreTipoVehiculo({ tipo: 'carro', carroceria: 'auto' }, 'es')).toBe('Carro');
  });

  it('cada país decide si lo muestra: Venezuela sí; Estados Unidos y Perú, no', () => {
    expect(perfilPasajeros('VE').motorraton).toBe(true);
    expect(muestraMotorraton('VE')).toBe(true);
    expect(muestraMotorraton('ve')).toBe(true);
    expect(muestraMotorraton('US')).toBe(false);
    expect(muestraMotorraton('PE')).toBe(false);
    expect(muestraMotorraton(null)).toBe(false);
  });

  it('sale del índice de compartido', () => {
    expect(indice.esMotorraton).toBe(esMotorraton);
    expect(indice.muestraMotorraton).toBe(muestraMotorraton);
  });
});
