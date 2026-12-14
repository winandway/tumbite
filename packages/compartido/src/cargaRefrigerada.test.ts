import { describe, expect, it } from 'vitest';
import {
  MERCANCIAS_FRIO,
  RANGOS_FRIO,
  factorRefrigeradoDesdeCava,
  lineaFrio,
  tarifaDeCarga,
  vehiculoRecibeCarga,
} from './carga';
import { faltaPapelesDeCarroceria, papelesDeCarroceria } from './carrocerias';
import { grupoDeCarroceria } from './flota';
import { esquemaPaqueteEnvio, esquemaTarifaViaje } from './viajes';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026, orden de Richard) — todos los países. Ficha:
 * docs/investigaciones-rea/2026-12-13-carga-refrigerada.md.
 */
describe('C-CARGA-REFRIGERADA (puro)', () => {
  it('la carga en frío solo la recibe un camión refrigerado; él sí lleva la seca de su tamaño', () => {
    for (const c of ['pickup', 'van', 'camion_350', 'camion_cerrado', 'camion_mudanza'])
      expect(vehiculoRecibeCarga({ carroceria: c }, 'camion_refrigerado'), c).toBe(false);
    expect(vehiculoRecibeCarga({ carroceria: 'camion_refrigerado' }, 'camion_refrigerado')).toBe(
      true,
    );
    // Aunque su conductor no acepte pedidos más chicos, el suyo sí.
    expect(
      vehiculoRecibeCarga(
        { carroceria: 'camion_refrigerado', aceptaMenores: false },
        'camion_refrigerado',
      ),
    ).toBe(true);
    expect(vehiculoRecibeCarga({ carroceria: 'camion_refrigerado' }, 'camion_cerrado')).toBe(true);
    expect(vehiculoRecibeCarga({ carroceria: 'camion_refrigerado' }, 'camion_mudanza')).toBe(false);
    expect(grupoDeCarroceria('camion_refrigerado')).toBe('camion');
  });

  it('su precio sale de su factor; sin factor la ciudad no lo ofrece', () => {
    const t = { base: 400, porKm: 70, porMinuto: 8, minimo: 800, cargaCerradoPb: 23_000 };
    expect(tarifaDeCarga(t, 'camion_refrigerado')).toBeNull();
    const pb = factorRefrigeradoDesdeCava(23_000, 13_000);
    expect(pb).toBe(29_900);
    expect(tarifaDeCarga({ ...t, cargaRefrigeradoPb: pb }, 'camion_refrigerado')).toMatchObject({
      base: Math.round((400 * pb) / 10_000),
    });
    expect(esquemaTarifaViaje.safeParse({ ...t, cargaRefrigeradoPb: 70_000 }).success).toBe(false);
  });

  it('el frío del cliente solo acepta los valores de la lista', () => {
    const base = {
      descripcion: 'Cajas de pollo',
      valorDeclarado: 1000,
      destinatario: { nombre: 'Ana Pérez', telefono: '3055550177' },
      sinProhibidos: true,
    };
    expect(
      esquemaPaqueteEnvio.safeParse({ ...base, frio: { rango: 'congelado', mercancia: 'carnes' } })
        .success,
    ).toBe(true);
    expect(
      esquemaPaqueteEnvio.safeParse({ ...base, frio: { rango: 'tibio', mercancia: 'carnes' } })
        .success,
    ).toBe(false);
    for (const r of RANGOS_FRIO)
      for (const m of MERCANCIAS_FRIO)
        for (const i of ['es', 'en'] as const)
          expect(lineaFrio({ rango: r, mercancia: m }, i)).toMatch(/\(.+°.+\) · .+/);
  });

  it('el refrigerado pide la foto de su equipo de frío y su permiso sanitario; los demás, nada aparte', () => {
    expect(papelesDeCarroceria('camion_refrigerado')).toEqual([
      'foto_equipo_frio',
      'permiso_sanitario',
    ]);
    expect(papelesDeCarroceria('camion_cerrado')).toEqual([]);
    expect(
      faltaPapelesDeCarroceria('camion_refrigerado', [
        { tipo: 'foto_equipo_frio', estado: 'pendiente' },
        { tipo: 'permiso_sanitario', estado: 'rechazado' },
      ]),
    ).toEqual(['permiso_sanitario']);
  });
});
