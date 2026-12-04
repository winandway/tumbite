import { afterEach, describe, expect, it } from 'vitest';
import {
  fijarDetectorDeLugar,
  hayDetectorDeLugar,
  lugarPorUbicacionDelTelefono,
} from './ubicacionRegistro';

/**
 * C-TELEFONO-AL-REGISTRARSE (4 dic 2026): la pieza compartida no depende de expo-location; la app
 * del cliente registra su lector y el selector de ciudad muestra «Usar mi ubicación». Sin lector
 * (la app del restaurante), el botón no sale y el selector sigue a mano.
 */
const LUGAR = {
  pais: 'VE' as const,
  estado: 'V',
  municipio: 'Sucre',
  ciudad: 'Caja Seca',
  lugarId: 'gn:1',
  lat: 9.15,
  lng: -71.08,
};

afterEach(() => fijarDetectorDeLugar(null));

describe('la ciudad desde la ubicación del teléfono', () => {
  it('sin lector no hay botón ni ciudad inventada', async () => {
    expect(hayDetectorDeLugar()).toBe(false);
    expect(await lugarPorUbicacionDelTelefono()).toBeNull();
  });

  it('con lector devuelve la ciudad del catálogo', async () => {
    fijarDetectorDeLugar(async () => LUGAR);
    expect(hayDetectorDeLugar()).toBe(true);
    expect(await lugarPorUbicacionDelTelefono()).toEqual(LUGAR);
  });

  it('si el lector falla, no rompe el registro: devuelve null', async () => {
    fijarDetectorDeLugar(async () => {
      throw new Error('sin GPS');
    });
    expect(await lugarPorUbicacionDelTelefono()).toBeNull();
  });
});
