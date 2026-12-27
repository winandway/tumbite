import { describe, expect, it } from 'vitest';
import {
  direccionDelSitio,
  esPlusCode,
  limpiarDetalles,
  lineaReferencia,
  seMovio,
  sinReferencia,
  textosPuntoExacto,
} from './puntoExacto';

// C-PUNTO-EXACTO (16 nov 2026): la dirección que sale del pin y los textos de la pantalla.
describe('C-PUNTO-EXACTO', () => {
  it('nunca muestra un plus code como dirección (El Vigía devolvía «CQPG+7F2»)', () => {
    expect(esPlusCode('CQPG+7F2')).toBe(true);
    expect(esPlusCode('Av. Don Pepe Rojas')).toBe(false);
    expect(direccionDelSitio({ name: 'CQPG+7F2', city: 'El Vigía', region: 'Mérida' })).toBe(
      'El Vigía, Mérida',
    );
  });

  it('arma calle y número, sector, ciudad y estado, sin repetir', () => {
    expect(
      direccionDelSitio({
        street: 'Avenida Don Pepe Rojas',
        streetNumber: '45',
        district: 'Centro',
        city: 'El Vigía',
        subregion: 'El Vigía',
        region: 'Mérida',
      }),
    ).toBe('Avenida Don Pepe Rojas 45, Centro, El Vigía, Mérida');
    expect(direccionDelSitio(null)).toBe('');
  });

  it('en Estados Unidos y Canadá el número va antes de la calle (como lo escribe el correo de allá)', () => {
    expect(
      direccionDelSitio({
        street: 'Grand River Ave',
        streetNumber: '43407',
        city: 'Novi',
        region: 'MI',
        isoCountryCode: 'US',
      }),
    ).toBe('43407 Grand River Ave, Novi, MI');
    expect(
      direccionDelSitio({
        street: 'Calle 5',
        streetNumber: '12',
        city: 'El Vigía',
        isoCountryCode: 'VE',
      }),
    ).toBe('Calle 5 12, El Vigía');
  });

  it('solo vuelve a leer la calle si el mapa se movió de verdad', () => {
    expect(seMovio(null, { lat: 1, lng: 1 })).toBe(true);
    expect(seMovio({ lat: 1, lng: 1 }, { lat: 1.00001, lng: 1 })).toBe(false);
    expect(seMovio({ lat: 1, lng: 1 }, { lat: 1.0002, lng: 1 })).toBe(true);
  });

  it('referencia y casa son opcionales, limpias y con su largo', () => {
    expect(limpiarDetalles({})).toEqual({ referencia: '', apto: '' });
    expect(
      limpiarDetalles({ referencia: '  frente a la   panadería ', apto: 'x'.repeat(80) }),
    ).toEqual({ referencia: 'frente a la panadería', apto: 'x'.repeat(60) });
    expect(lineaReferencia({ referencia: 'Frente a la panadería', apto: 'Casa 12' })).toBe(
      'Casa 12 · Frente a la panadería',
    );
    expect(lineaReferencia({ referencia: '', apto: null })).toBe('');
  });

  it('C-REFERENCIA-PRIVADA: quita solo la referencia; una dirección sin ella sale igual, entera', () => {
    expect(sinReferencia('Calle 5, El Vigía · Casa 12 · Ref.: portón negro, clave 1234')).toBe(
      'Calle 5, El Vigía · Casa 12',
    );
    for (const d of [
      '',
      'Calle 5, El Vigía, Mérida, Venezuela',
      'Calle 5 · Casa 12',
      'Av. Refinería, sector Ref. Norte, Puerto Ordaz',
      'Conjunto El Ref: torre 2 · Piso 3',
      '43381 Grand River Ave, Novi, MI 48375, USA',
    ])
      expect(sinReferencia(d)).toBe(d);
  });

  it('los textos están en los dos idiomas y el botón no dice «ubicación»', () => {
    for (const i of ['es', 'en'] as const) {
      const t = textosPuntoExacto(i);
      expect(t.confirmar).toBeTruthy();
      expect(t.estoyAqui.toLowerCase()).not.toMatch(/ubicaci|location/);
    }
    expect(textosPuntoExacto('es').confirmar).toBe('Confirmar este punto');
    // C-RECOGIDA-GPS-FRESCA: el punto de encuentro confirma «la recogida», como Uber y DiDi.
    expect(textosPuntoExacto('es').confirmarRecogida).toBe('Confirmar recogida');
    expect(textosPuntoExacto('en').confirmarRecogida).toBe('Confirm pickup');
    expect(textosPuntoExacto('es').estoyAqui).toBe('Estoy aquí');
  });
});
