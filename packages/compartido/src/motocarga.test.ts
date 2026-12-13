import { describe, expect, it } from 'vitest';
import {
  esMotocarga,
  motocargaEntreMotoYCarro,
  motocargaPermite,
  muestraMotocarga,
  nombreMotocarga,
  paraQueMotocarga,
  precioRutaMotocarga,
  tarifaMotocargaPuntoMedio,
} from './motocarga';
import { nombreTipoVehiculo } from './nombreVehiculo';
import { TIPOS_FLOTA, grupoFlota, nombreGrupoFlota } from './flota';
import { esServicioDeEnvio } from './carga';
import { SERVICIOS_VIAJE } from './viajes';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La moto de tres ruedas con
 * cajón de carga: su propio servicio, su propio precio ENTRE Moto y Carro, y su propio reparto.
 */
const MOTO = { base: 100, porKm: 40, porMinuto: 5, minimo: 150 };
const CARRO = { base: 200, porKm: 80, porMinuto: 10, minimo: 300 };

describe('C-MOTOCARGA: el vehículo', () => {
  it('solo una moto con la marca es motocarga, y se nombra «Motocarga»', () => {
    expect(esMotocarga({ tipo: 'moto', carroceria: 'motocarga' })).toBe(true);
    expect(esMotocarga({ tipo: 'carro', carroceria: 'motocarga' })).toBe(false);
    expect(esMotocarga({ tipo: 'moto', carroceria: 'motorraton' })).toBe(false);
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motocarga' }, 'es')).toBe('Motocarga');
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motocarga' }, 'en')).toBe('Cargo trike');
    expect(nombreMotocarga('es')).toBe('Motocarga');
    expect(paraQueMotocarga('es')).toBe('Para lo que no cabe en una moto');
  });

  it('Venezuela la ofrece al registrarse; Estados Unidos no', () => {
    expect(muestraMotocarga('VE')).toBe(true);
    expect(muestraMotocarga('US')).toBe(false);
    expect(muestraMotocarga(null)).toBe(false);
  });

  it('tiene su propio grupo en la franja de flota, entre Moto y Auto', () => {
    expect(TIPOS_FLOTA.slice(0, 4)).toEqual(['moto', 'motocarga', 'motocarro', 'auto']);
    expect(grupoFlota('moto', 'motocarga')).toBe('motocarga');
    expect(grupoFlota('moto', 'motorraton')).toBe('moto');
    expect(nombreGrupoFlota('motocarga', 'es')).toBe('Motocargas');
  });

  it('el servicio es un envío (PIN, sin paradas) y un viaje cotizable', () => {
    expect(esServicioDeEnvio('motocarga')).toBe(true);
    expect(SERVICIOS_VIAJE).toContain('motocarga');
  });
});

describe('C-MOTOCARGA: el reparto', () => {
  const mc = { tipo: 'moto', carroceria: 'motocarga' };
  const moto = { tipo: 'moto', carroceria: 'auto' };
  it('un pedido de Motocarga solo a una motocarga; Moto con pasajeros nunca a una motocarga', () => {
    expect(motocargaPermite('motocarga', mc)).toBe(true);
    expect(motocargaPermite('motocarga', moto)).toBe(false);
    expect(motocargaPermite('motocarga', null)).toBe(false);
    expect(motocargaPermite('moto', mc)).toBe(false);
    expect(motocargaPermite('moto', moto)).toBe(true);
    // Comida y Envíos no cambian.
    expect(motocargaPermite('envios', mc)).toBe(true);
    expect(motocargaPermite('comida', mc)).toBe(true);
  });
});

describe('C-MOTOCARGA: el precio, entre Moto y Carro', () => {
  it('cada monto va al punto medio', () => {
    const t = tarifaMotocargaPuntoMedio(MOTO, CARRO, 1);
    expect(t).toEqual({ base: 150, porKm: 60, porMinuto: 8, minimo: 225 });
    expect(motocargaEntreMotoYCarro(MOTO, t, CARRO)).toBe(true);
  });

  it('con el redondeo de la ciudad, sin pegarse a Moto ni a Carro', () => {
    // Paso 100: 225 al paso daría 200 (dentro) y la base 150 daría 200 (= Carro): se queda en 150.
    const t = tarifaMotocargaPuntoMedio(MOTO, CARRO, 100);
    expect(t.minimo).toBe(200);
    expect(t.base).toBe(150);
    expect(motocargaEntreMotoYCarro(MOTO, t, CARRO)).toBe(true);
  });

  it('la comprobación falla si la motocarga cuesta como Moto o como Carro', () => {
    expect(motocargaEntreMotoYCarro(MOTO, MOTO, CARRO)).toBe(false);
    expect(motocargaEntreMotoYCarro(MOTO, CARRO, CARRO)).toBe(false);
    expect(motocargaEntreMotoYCarro(MOTO, { ...CARRO, minimo: 400 }, CARRO)).toBe(false);
  });

  it('el precio fijo de un lugar va al punto medio y nunca bajo el mínimo (C-CARRERA-MINIMA)', () => {
    expect(precioRutaMotocarga(200, 400, 225, 1)).toBe(300);
    expect(precioRutaMotocarga(100, 160, 225, 1)).toBe(225);
    expect(precioRutaMotocarga(200, 400, 0, 100)).toBe(300);
  });
});
