import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  opcionDeVehiculo,
  opcionesDeVehiculo,
  serviciosParaActivar,
  tipoDeOpcion,
  tiposDisponibles,
} from './tiposVehiculo';

/**
 * C-MOTORRATON (9 dic 2026, orden de Richard por Gerencia) — Venezuela. En Valencia y Maracay los
 * conductores con moto pequeña tipo scooter («motorratón») no encontraban su vehículo al registrarse.
 * Ahora «Motorratón» es una tarjeta propia (justo después de «Moto») en los países que lo ofrecen; se
 * guarda como moto con su marca, así recibe viajes de Moto y envíos. Marca y modelo se escriben a
 * mano: ningún modelo queda fuera.
 */
const raiz = join(import.meta.dirname, '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-MOTORRATON en Driver', () => {
  it('con su país lo ofrece, «Motorratón» va justo después de Moto y los cinco siguen siempre', () => {
    expect(opcionesDeVehiculo(true)).toEqual([
      'moto',
      'motorraton',
      'carro',
      'scooter',
      'bicicleta',
      'a_pie',
    ]);
    expect(opcionesDeVehiculo(false)).toEqual(tiposDisponibles());
  });

  it('se guarda como moto y un vehículo guardado vuelve a su tarjeta', () => {
    expect(tipoDeOpcion('motorraton')).toBe('moto');
    expect(tipoDeOpcion('carro')).toBe('carro');
    expect(opcionDeVehiculo({ tipo: 'moto', carroceria: 'motorraton' })).toBe('motorraton');
    expect(opcionDeVehiculo({ tipo: 'moto', carroceria: 'auto' })).toBe('moto');
    // Sirve para Moto: a quien solo hace Carro le ofrece activar Moto, como una moto.
    expect(serviciosParaActivar(tipoDeOpcion('motorraton'), ['carro'])).toEqual(['moto']);
    expect(serviciosParaActivar(tipoDeOpcion('motorraton'), ['envios'])).toEqual([]);
  });

  it('«Agrega tu vehículo» muestra la tarjeta con su imagen, su aviso y la manda como moto', () => {
    const agregar = leer('vehiculo/AgregarVehiculo.tsx');
    // C-MOTOCARGA (13 dic 2026): la llamada suma un segundo valor (perfil.motocarga).
    expect(agregar).toMatch(/opcionesDeVehiculo\(\s*Boolean\(papeles\?\.perfil\.motorraton\)/);
    expect(agregar).toContain("motorraton: 'Motorratón'");
    expect(agregar).toContain("motorraton: 'Scooter / small motorcycle'");
    expect(agregar).toContain('IMG.flotaMotorraton');
    expect(agregar).toContain('testID="vehiculo-aviso-motorraton"');
    expect(agregar).toMatch(/opcion === 'motorraton' \? \{ carroceria: MOTORRATON \}/);
    // El nombre largo en inglés baja a dos renglones: nunca se corta.
    const tarjeta = agregar.slice(agregar.indexOf('{de(t.tipos, id) ?? id}') - 200);
    expect(tarjeta).toContain('numberOfLines={2}');
    expect(existsSync(join(raiz, '..', 'assets', 'driver', 'flota-motorraton.webp'))).toBe(true);
  });

  it('marca y modelo se escriben a mano (casillas de texto libre, nunca una lista cerrada)', () => {
    for (const archivo of ['vehiculo/AgregarVehiculo.tsx', 'viajes/AltaPasajeros.tsx']) {
      const codigo = leer(archivo);
      expect(codigo).toMatch(/casilla\('marca'/);
      expect(codigo).toMatch(/casilla\('modelo'/);
      expect(codigo).not.toMatch(/MARCAS_|MODELOS_|<Picker/);
    }
  });

  it('el alta de Moto también elige Moto o Motorratón donde el país lo ofrece', () => {
    const alta = leer('viajes/AltaPasajeros.tsx');
    expect(alta).toContain("servicio === 'moto' && papeles?.perfil.motorraton");
    expect(alta).toContain('testID="moto-tipo"');
    expect(alta).toContain('{ carroceria: MOTORRATON }');
  });

  it('«Mi vehículo» lo nombra «Mi motorratón» con su imagen', () => {
    const perfil = leer('servicios/PerfilAcordeon.tsx');
    expect(perfil).toContain("esMotorraton(v) ? 'motorraton' : v.tipo");
    expect(perfil).toContain('IMG.flotaMotorraton');
    expect(leer('servicios/textos.ts')).toContain("motorraton: 'Mi motorratón'");
  });
});
