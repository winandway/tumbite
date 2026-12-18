import { describe, expect, it } from 'vitest';
import {
  VIAJE_DIRECTO,
  codigoCortoConductor,
  enlaceViajeDirecto,
  normalizarCodigoConductor,
} from './viajeDirecto';

/** C-VIAJE-DIRECTO (17 dic 2026): el código que dicta el conductor y lo que se busca con él. */
describe('C-VIAJE-DIRECTO: el código del conductor', () => {
  it('«0428» se dicta corto y se busca con las 6 cifras de su ID', () => {
    expect(codigoCortoConductor('VE-ELV-000428')).toBe('0428');
    expect(codigoCortoConductor('VE-ELV-012345')).toBe('12345');
    expect(codigoCortoConductor('VE-ELV-000007')).toBe('0007');
    expect(codigoCortoConductor(null)).toBe('');
    for (const t of ['428', '0428', ' 04 28 ', '000428'])
      expect(normalizarCodigoConductor(t)).toEqual({ tipo: 'numero', numero: '000428' });
    expect(normalizarCodigoConductor('ve-elv-000428')).toEqual({
      tipo: 'completo',
      codigo: 'VE-ELV-000428',
    });
  });
  it('lo que no es un código no se busca (ni el cero ni letras sueltas)', () => {
    for (const t of ['', '0', '0000', 'abc', '1234567', 'VE-ELV-12'])
      expect(normalizarCodigoConductor(t), t).toBeNull();
  });
  it('el QR abre «Pedir viaje» de Divoox con el conductor (y Carro si es su vehículo)', () => {
    expect(enlaceViajeDirecto('https://divoox.com/', 'VE-ELV-000428')).toBe(
      'https://divoox.com/app/ride?conductor=VE-ELV-000428',
    );
    expect(enlaceViajeDirecto('https://divoox.com', 'VE-ELV-000428', 'carro')).toBe(
      'https://divoox.com/app/ride?conductor=VE-ELV-000428&servicio=carro',
    );
  });
  it('los candados quedan en sus números (cambiarlos es una decisión con su ficha)', () => {
    expect(VIAJE_DIRECTO).toEqual({
      metrosMaximo: 200,
      segundosUbicacion: 120,
      porClienteDia: 6,
      porConductorHora: 4,
      busquedasPorHora: 20,
    });
  });
});
