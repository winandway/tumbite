import { describe, expect, it } from 'vitest';
import { datosAltaRapida, faltaEnAlta } from './altaRapidaLogica';

/** C-ALTA-NATIVA (14 dic 2026): el negocio se crea con tres datos, sin salir de la app. */
const BASE = { tipo: '', nombre: '', direccion: '', lat: '', lng: '', telefono: '' };

describe('C-ALTA-NATIVA: alta del negocio con tres datos', () => {
  it('pide solo qué vende, el nombre y la dirección', () => {
    expect(faltaEnAlta(BASE)).toBe('tipo');
    expect(faltaEnAlta({ ...BASE, tipo: 'restaurante' })).toBe('nombre');
    expect(faltaEnAlta({ ...BASE, tipo: 'agua', nombre: 'Agua Clara' })).toBe('direccion');
    // C-ALTA-CON-PUNTO: la dirección escrita a mano no basta: hay que tocar la sugerencia.
    expect(
      faltaEnAlta({ ...BASE, tipo: 'agua', nombre: 'Agua Clara', direccion: 'Av. Bolívar 10' }),
    ).toBe('punto');
    expect(
      faltaEnAlta({
        ...BASE,
        tipo: 'agua',
        nombre: 'Agua Clara',
        direccion: 'Av. Bolívar 10',
        lat: '8.29',
        lng: '-62.73',
      }),
    ).toBeNull();
  });

  it('el cuerpo pasa el esquema del servidor, con el punto solo si vino de una sugerencia', () => {
    const d = datosAltaRapida({
      ...BASE,
      tipo: 'restaurante',
      nombre: ' Pizzería La Esquina ',
      direccion: 'Av. Bolívar Norte, Valencia',
      lat: '10.18',
      lng: '-68.0',
    });
    expect(d).toMatchObject({
      nombre: 'Pizzería La Esquina',
      tipoComercio: 'restaurante',
      lat: 10.18,
      lng: -68,
      telefono: '',
    });
    const sinPunto = datosAltaRapida({
      ...BASE,
      tipo: 'mercado',
      nombre: 'Mercado Ejemplo',
      direccion: 'Calle 5, El Vigía',
      lat: '10.1',
    });
    expect(sinPunto.lat).toBeNull();
    expect(sinPunto.lng).toBeNull();
  });
});
