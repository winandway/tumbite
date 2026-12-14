import { describe, expect, it } from 'vitest';
import {
  AYUDANTES_MAXIMOS,
  TARIFA_CARGA_VENEZUELA,
  VEHICULOS_CARGA,
  carroceriaHaceCarga,
  esServicioDeEnvio,
  montoAyudantes,
  tarifaDeCarga,
  textoVehiculoCarga,
  vehiculoRecibeCarga,
  vehiculosCargaOfrecidos,
} from './carga';
import { esquemaTarifaViaje } from './viajes';
import { tarifaDeMercado } from './perfilPasajeros';

// C-CARGA (8 dic 2026, orden de Richard) — todos los países. Fletes y mudanzas: vehículo, factor y
// ayudantes (ficha docs/investigaciones-rea/2026-12-08-carga-y-mudanzas.md).
describe('Divoox Carga (C-CARGA)', () => {
  it('cada vehículo va por su factor; sin factor, la ciudad no lo ofrece', () => {
    const t = { base: 400, porKm: 70, porMinuto: 8, minimo: 800, cargaVanPb: 12_500 };
    expect(tarifaDeCarga(t, 'pickup')).toBe(t);
    expect(tarifaDeCarga(t, 'van')).toMatchObject({
      base: 500,
      porKm: 88,
      porMinuto: 10,
      minimo: 1000,
    });
    expect(tarifaDeCarga(t, 'camion_350')).toBeNull();
    expect(vehiculosCargaOfrecidos(t)).toEqual(['pickup', 'van']);
    // C-CARGA-REFRIGERADA: Venezuela nace sin el refrigerado (su precio lo aprueba la gerencia).
    expect(vehiculosCargaOfrecidos(TARIFA_CARGA_VENEZUELA)).toEqual(
      VEHICULOS_CARGA.filter((v) => v !== 'camion_refrigerado'),
    );
  });

  it('los ayudantes van de 0 a 3 y suman su monto', () => {
    expect(montoAyudantes({ cargoAyudante: 500 }, 2)).toBe(1000);
    expect(montoAyudantes({ cargoAyudante: 500 }, 9)).toBe(500 * AYUDANTES_MAXIMOS);
    expect(montoAyudantes({ cargoAyudante: 500 }, -1)).toBe(0);
    expect(montoAyudantes({}, 2)).toBe(0);
  });

  it('recibe el mismo tamaño; uno más grande solo si no lo apagó; nunca uno más chico ni un auto', () => {
    expect(vehiculoRecibeCarga({ carroceria: 'camion_350' }, 'camion_350')).toBe(true);
    expect(vehiculoRecibeCarga({ carroceria: 'camion_mudanza' }, 'pickup')).toBe(true);
    expect(
      vehiculoRecibeCarga({ carroceria: 'camion_mudanza', aceptaMenores: false }, 'pickup'),
    ).toBe(false);
    expect(vehiculoRecibeCarga({ carroceria: 'pickup' }, 'van')).toBe(false);
    expect(vehiculoRecibeCarga({ carroceria: 'pickup_doble' }, 'pickup')).toBe(true);
    expect(vehiculoRecibeCarga({ carroceria: 'auto' }, 'pickup')).toBe(false);
    expect(carroceriaHaceCarga('camioneta')).toBe(false);
    expect(carroceriaHaceCarga('van')).toBe(true);
  });

  it('Carga va por el circuito de envíos; la tarifa de Venezuela es válida', () => {
    expect(esServicioDeEnvio('carga')).toBe(true);
    expect(esServicioDeEnvio('envios')).toBe(true);
    expect(esServicioDeEnvio('carro')).toBe(false);
    const ve = tarifaDeMercado('VE', 'carga');
    expect(ve).not.toBeNull();
    expect(esquemaTarifaViaje.safeParse(ve).success).toBe(true);
    expect(tarifaDeMercado('US', 'carga')).toBeNull();
  });

  it('cada vehículo tiene nombre, detalle y capacidad en español y en inglés', () => {
    for (const v of VEHICULOS_CARGA)
      for (const idioma of ['es', 'en'] as const) {
        const t = textoVehiculoCarga(v, idioma);
        expect(t?.nombre).toBeTruthy();
        expect(t?.detalle).toBeTruthy();
        expect(t?.capacidad).toMatch(idioma === 'en' ? /lb/ : /kg/);
      }
    expect(textoVehiculoCarga('nave', 'es')).toBeNull();
  });
});
