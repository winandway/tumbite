import { describe, expect, it } from 'vitest';
import {
  cruceDePlacas,
  distanciaPlaca,
  estadoDeCruce,
  normalizarPlaca,
  placaConFormato,
} from './placaCruzada';

/**
 * C-PLACA-CRUZADA (5 dic 2026, Richard): la placa de la foto de la placa se cruza con la del registro
 * del vehículo y con la que escribió el conductor, para que el equipo lo vea en la ficha.
 */
describe('C-PLACA-CRUZADA: la placa de la foto contra el registro', () => {
  const docs = (placaFoto: string, placaRegistro: string) => [
    { id: 'f', tipo: 'foto_placa', placaLeida: placaFoto },
    { id: 'r', tipo: 'registro', placaLeida: placaRegistro },
  ];

  it('la misma placa en los dos dice «igual»', () => {
    const c = cruceDePlacas(docs('AH4JQ2T', 'AH4JQ2T'), 'AH4JQ2T');
    expect(c.get('f')?.estado).toBe('igual');
    expect(c.get('r')?.estado).toBe('igual');
    expect(c.get('f')?.placa).toBe('AH4JQ2T');
  });

  it('placas de verdad distintas dicen «distinta» y muestran contra qué se comparó (la escrita)', () => {
    const c = cruceDePlacas(docs('KM7P51R', 'AA4X83W'), 'AA4X83W');
    expect(c.get('f')?.estado).toBe('distinta');
    expect(c.get('f')?.contra).toBe('AA4X83W');
    expect(c.get('r')?.estado).toBe('igual');
  });

  it('aguanta guiones, espacios y minúsculas', () => {
    const c = cruceDePlacas(docs('ah4-jq2t', 'AH4 JQ2T'), 'AH4JQ2T');
    expect(c.get('f')?.estado).toBe('igual');
    expect(c.get('r')?.estado).toBe('igual');
    expect(normalizarPlaca('ah4-jq2t')).toBe('AH4JQ2T');
  });

  it('sin registro, se compara con la placa escrita', () => {
    const c = cruceDePlacas([{ id: 'f', tipo: 'foto_placa', placaLeida: 'AH4JQ2T' }], 'AH4JQ2T');
    expect(c.get('f')).toEqual({ estado: 'igual', placa: 'AH4JQ2T', contra: 'AH4JQ2T' });
  });

  it('si no hay con qué comparar, la deja «unica» (una persona decide)', () => {
    const c = cruceDePlacas([{ id: 'f', tipo: 'foto_placa', placaLeida: 'AH4JQ2T' }], null);
    expect(c.get('f')?.estado).toBe('unica');
  });

  it('una foto sin placa leída no inventa un cruce', () => {
    const c = cruceDePlacas(docs('', ''), 'AH4JQ2T');
    expect(c.size).toBe(0);
  });
});

/**
 * C-LECTOR-PAPELES (17 dic 2026, Richard por Gerencia, caso de VE-PUE-000257): una lectura que se comió
 * o confundió uno o dos caracteres ya no se pinta «no coincide»: queda «dudosa» y la mira una persona.
 */
describe('C-LECTOR-PAPELES: lo mal leído queda «dudosa», no «no coincide»', () => {
  it('el caso real: placa «AA483H» y título «AA4X93W» contra la escrita «AA4X83W»', () => {
    const c = cruceDePlacas(
      [
        { id: 'f', tipo: 'foto_placa', placaLeida: 'AA483H' },
        { id: 'r', tipo: 'registro', placaLeida: 'AA4X93W' },
      ],
      'AA4X83W',
    );
    expect(c.get('f')).toEqual({ estado: 'dudosa', placa: 'AA483H', contra: 'AA4X83W' });
    expect(c.get('r')).toEqual({ estado: 'dudosa', placa: 'AA4X93W', contra: 'AA4X83W' });
  });

  it('cada lectura se cruza primero con la escrita: una buena no la tumba la otra mala', () => {
    const c = cruceDePlacas(
      [
        { id: 'f', tipo: 'foto_placa', placaLeida: 'AA4X83W' },
        { id: 'r', tipo: 'registro', placaLeida: 'AA4X93W' },
      ],
      'AA4X83W',
    );
    expect(c.get('f')?.estado).toBe('igual');
    expect(c.get('r')?.estado).toBe('dudosa');
  });

  it('sin placa escrita, se cruzan entre sí', () => {
    const c = cruceDePlacas(
      [
        { id: 'f', tipo: 'foto_placa', placaLeida: 'AA4X83W' },
        { id: 'r', tipo: 'registro', placaLeida: 'AA4X83W' },
      ],
      null,
    );
    expect(c.get('f')?.estado).toBe('igual');
  });

  it('formatos de Venezuela: moto, carro, carro viejo y carga', () => {
    for (const p of ['AA4X83W', 'AB123CD', 'ABC12D', 'A12BC3D'])
      expect(placaConFormato(p)).toBe(true);
    for (const p of ['AA483H', 'AA4X8', 'AAAA1X93W', '']) expect(placaConFormato(p)).toBe(false);
    expect(placaConFormato('7ABC123', 'US')).toBe(true);
  });

  it('distancia: un carácter comido o cambiado cuenta uno', () => {
    expect(distanciaPlaca('AA483H', 'AA4X83W')).toBe(2);
    expect(distanciaPlaca('AA4X93W', 'AA4X83W')).toBe(1);
    expect(distanciaPlaca('AA4X83W', 'aa4-x83w')).toBe(0);
  });

  it('una lectura sin formato válido nunca dice «distinta», aunque esté lejos', () => {
    expect(estadoDeCruce('KJW67', 'AA4X83W')).toBe('dudosa');
    expect(estadoDeCruce('KM7P51R', 'AA4X83W')).toBe('distinta');
    expect(estadoDeCruce('AA4X83W', '')).toBe('unica');
  });
});
