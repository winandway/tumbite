import { describe, expect, it } from 'vitest';
import {
  type AlmacenDeSesion,
  LLAVE_LLEGADA_PORTADA,
  guardarLlegadaPortada,
  limpiarLlegada,
  sinDatosDeLlegada,
  tomarDireccionDeLlegada,
  tomarPuntoDeLlegada,
} from './llegadaPortada';

function almacen(): AlmacenDeSesion & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
}

// C-DATOS-FUERA-DE-LA-CONSULTA: lo que la persona le dice a la portada pasa por la sesión del navegador.
describe('C-DATOS-FUERA-DE-LA-CONSULTA · la llegada desde la portada', () => {
  it('guarda el punto y la dirección, y la app los toma una sola vez', () => {
    const a = almacen();
    expect(
      guardarLlegadaPortada(a, { lat: 8.62, lng: -71.65, direccion: ' Av. 15, El Vigía ' }),
    ).toBe(true);
    expect(tomarPuntoDeLlegada(a)).toEqual({ lat: 8.62, lng: -71.65 });
    // El punto ya se tomó; la dirección sigue ahí para el carrito.
    expect(tomarPuntoDeLlegada(a)).toBeNull();
    expect(tomarDireccionDeLlegada(a)).toBe('Av. 15, El Vigía');
    expect(tomarDireccionDeLlegada(a)).toBeNull();
    expect(a.datos.has(LLAVE_LLEGADA_PORTADA)).toBe(false);
  });

  it('solo la dirección escrita también viaja', () => {
    const a = almacen();
    expect(guardarLlegadaPortada(a, { direccion: '48375' })).toBe(true);
    expect(tomarPuntoDeLlegada(a)).toBeNull();
    expect(tomarDireccionDeLlegada(a)).toBe('48375');
  });

  it('descarta lo que no es un punto real o viene roto', () => {
    expect(limpiarLlegada({ lat: 'abc', lng: 3 })).toBeNull();
    expect(limpiarLlegada({ lat: 120, lng: 3 })).toBeNull();
    expect(limpiarLlegada({ lat: '8.5', lng: '-71.6' })).toEqual({ lat: 8.5, lng: -71.6 });
    expect(limpiarLlegada({ direccion: 'x'.repeat(500) })?.direccion).toHaveLength(200);
    const a = almacen();
    a.setItem(LLAVE_LLEGADA_PORTADA, '{roto');
    expect(tomarPuntoDeLlegada(a)).toBeNull();
    expect(tomarDireccionDeLlegada(a)).toBeNull();
  });

  it('sin almacenamiento (o si el navegador no deja guardar) avisa con false', () => {
    expect(guardarLlegadaPortada(null, { direccion: 'x' })).toBe(false);
    const cerrado: AlmacenDeSesion = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(guardarLlegadaPortada(cerrado, { direccion: 'x' })).toBe(false);
    expect(guardarLlegadaPortada(almacen(), {})).toBe(false);
  });

  it('limpia la barra del navegador y deja lo demás', () => {
    expect(sinDatosDeLlegada('/app/?lat=8.6&lng=-71.6&direccion=Av.%2015')).toBe('/app/');
    expect(sinDatosDeLlegada('/app/?servicio=moto&lat=1&lng=2#x')).toBe('/app/?servicio=moto#x');
    expect(sinDatosDeLlegada('https://divoox.com/es/app/?direccion=a')).toBe('/es/app/');
  });
});
