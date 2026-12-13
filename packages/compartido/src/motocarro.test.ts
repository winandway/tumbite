import { describe, expect, it } from 'vitest';
import {
  PLAZAS_MOTOCARRO,
  esMotocarro,
  muestraMotocarro,
  nombreMotocarro,
  paraQueMotocarro,
  plazasMotocarro,
  puestosMotocarro,
} from './motocarro';
import { motocargaPermite } from './motocarga';
import { carroceriaDeMoto, nombreTipoVehiculo } from './nombreVehiculo';
import { TIPOS_FLOTA, grupoFlota, nombreGrupoFlota } from './flota';
import { esServicioDeEnvio } from './carga';
import { SERVICIOS_VIAJE, vehiculoLlevaPaquete } from './viajes';
import { SERVICIOS_MONITOREO, servicioDeOperacion } from './monitoreoServicios';
import { perfilPasajeros } from './perfilPasajeros';

/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La moto de tres ruedas CERRADA,
 * con techo: lleva pasajeros (sus puestos) y carga. Reemplaza al motorratón, que se retiró: una moto
 * pequeña es simplemente «Moto».
 */
describe('C-MOTOCARRO: el vehículo', () => {
  it('solo una moto con la marca es motocarro, y se nombra «Motocarro»', () => {
    expect(esMotocarro({ tipo: 'moto', carroceria: 'motocarro' })).toBe(true);
    expect(esMotocarro({ tipo: 'carro', carroceria: 'motocarro' })).toBe(false);
    expect(esMotocarro({ tipo: 'moto', carroceria: 'motocarga' })).toBe(false);
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motocarro' }, 'es')).toBe('Motocarro');
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motocarro' }, 'en')).toBe(
      'Covered trike',
    );
    expect(nombreMotocarro('es')).toBe('Motocarro');
    expect(paraQueMotocarro('es')).toBe('Viaja bajo techo, caben varios');
    expect(puestosMotocarro(3, 'es')).toBe('3 puestos');
    expect(puestosMotocarro(1, 'en')).toBe('1 seat');
  });

  it('los puestos van de 1 a 6 y nacen en 3', () => {
    expect(plazasMotocarro(undefined)).toBe(PLAZAS_MOTOCARRO.porDefecto);
    expect(plazasMotocarro(9)).toBe(6);
    expect(plazasMotocarro(0)).toBe(1);
    expect(plazasMotocarro(4)).toBe(4);
  });

  it('Venezuela lo ofrece al registrarse; Estados Unidos no', () => {
    expect(muestraMotocarro('VE')).toBe(true);
    expect(muestraMotocarro('US')).toBe(false);
    expect(muestraMotocarro(null)).toBe(false);
  });

  it('el motorratón ya no existe: ningún país lo ofrece y se nombra «Moto»', () => {
    expect(perfilPasajeros('VE')).not.toHaveProperty('motorraton');
    expect(nombreTipoVehiculo({ tipo: 'moto', carroceria: 'motorraton' }, 'es')).toBe('Moto');
    expect(grupoFlota('moto', 'motorraton')).toBe('moto');
    // Lo que manden las apps viejas se guarda como moto normal.
    expect(carroceriaDeMoto('motorraton')).toBeNull();
    expect(carroceriaDeMoto('motocarro')).toBe('motocarro');
    expect(carroceriaDeMoto('motocarga')).toBe('motocarga');
  });

  it('tiene su grupo en la franja de flota, después de las motocargas', () => {
    expect(TIPOS_FLOTA.slice(0, 4)).toEqual(['moto', 'motocarga', 'motocarro', 'auto']);
    expect(grupoFlota('moto', 'motocarro')).toBe('motocarro');
    expect(nombreGrupoFlota('motocarro', 'es')).toBe('Motocarros');
  });

  it('el servicio es un viaje de pasajeros cotizable, con su pestaña en Pedidos en curso', () => {
    expect(SERVICIOS_VIAJE).toContain('motocarro');
    expect(esServicioDeEnvio('motocarro')).toBe(false);
    expect(SERVICIOS_MONITOREO).toContain('motocarro');
    expect(servicioDeOperacion('motocarro')).toBe('motocarro');
  });

  it('lleva un paquete de cualquier tamaño', () => {
    expect(vehiculoLlevaPaquete('grande', { tipo: 'moto', carroceria: 'motocarro' })).toBe(true);
  });
});

describe('C-MOTOCARRO: el reparto', () => {
  const mcarro = { tipo: 'moto', carroceria: 'motocarro' };
  const mcarga = { tipo: 'moto', carroceria: 'motocarga' };
  const moto = { tipo: 'moto', carroceria: null };
  it('Motocarro solo a un motocarro; Motocarga a motocarga o motocarro; Moto a ninguno de los dos', () => {
    expect(motocargaPermite('motocarro', mcarro)).toBe(true);
    expect(motocargaPermite('motocarro', mcarga)).toBe(false);
    expect(motocargaPermite('motocarro', moto)).toBe(false);
    expect(motocargaPermite('motocarga', mcarro)).toBe(true);
    expect(motocargaPermite('motocarga', mcarga)).toBe(true);
    expect(motocargaPermite('motocarga', moto)).toBe(false);
    expect(motocargaPermite('moto', mcarro)).toBe(false);
    expect(motocargaPermite('envios', mcarro)).toBe(true);
  });
});
