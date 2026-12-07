import { describe, expect, it } from 'vitest';
import {
  MAXIMO_PERSONAS,
  cuerpoParaOtro,
  erroresPersona,
  inicial,
  leerPersonas,
  personaDelBorrador,
  pila,
  sumarPersona,
  textosParaOtro,
} from './paraOtro';

/** C-VIAJE-TERCERO: el «¿Para quién es el viaje?» de la app del cliente. */
describe('C-VIAJE-TERCERO · para quién es el viaje', () => {
  it('recuerda las últimas personas, la más reciente primero, sin repetir y con tope', () => {
    let lista = sumarPersona([], { nombre: 'Rosa  Pérez ', telefono: '' });
    lista = sumarPersona(lista, { nombre: 'Luis Gómez', telefono: '3055550100' });
    lista = sumarPersona(lista, { nombre: 'rosa pérez', telefono: '3055550123' });
    expect(lista.map((p) => p.nombre)).toEqual(['rosa pérez', 'Luis Gómez']);
    expect(lista[0]?.telefono).toBe('3055550123');
    for (let n = 0; n < 10; n++)
      lista = sumarPersona(lista, { nombre: `Persona ${'abcdefghij'[n]}`, telefono: '' });
    expect(lista).toHaveLength(MAXIMO_PERSONAS);
  });

  it('lo guardado dañado o con un nombre que no es de persona no se muestra', () => {
    expect(leerPersonas('no es json')).toEqual([]);
    expect(leerPersonas('{"nombre":"Rosa"}')).toEqual([]);
    expect(
      leerPersonas(
        JSON.stringify([
          { nombre: 'Rosa Pérez', telefono: '' },
          { nombre: 'rosa@correo.com', telefono: '' },
          { nombre: 'Rosa', telefono: 5 },
        ]),
      ),
    ).toEqual([{ nombre: 'Rosa Pérez', telefono: '' }]);
    expect(personaDelBorrador('')).toBeNull();
    expect(personaDelBorrador('{"nombre":"Rosa Pérez","telefono":""}')?.nombre).toBe('Rosa Pérez');
  });

  it('el nombre es obligatorio y de persona; el celular es opcional pero, si va, válido', () => {
    expect(erroresPersona({ nombre: '', telefono: '' }, 'es').has('nombre')).toBe(true);
    expect(erroresPersona({ nombre: 'Rosa 2', telefono: '' }, 'es').has('nombre')).toBe(true);
    expect(erroresPersona({ nombre: 'Rosa Pérez', telefono: '' }, 'es').size).toBe(0);
    expect(
      erroresPersona({ nombre: 'Rosa Pérez', telefono: '12' }, 'es', 'US').has('telefono'),
    ).toBe(true);
  });

  it('al servidor va el nombre limpio y, solo en efectivo, la casilla y la ubicación', () => {
    expect(
      cuerpoParaOtro(
        { nombre: ' Rosa  Pérez ', telefono: '' },
        { conQuienPide: false, ubicacion: null },
      ),
    ).toEqual({ nombre: 'Rosa Pérez' });
    expect(
      cuerpoParaOtro(
        { nombre: 'Rosa Pérez', telefono: '3055550123' },
        { conQuienPide: true, ubicacion: { lat: 1, lng: 2 } },
      ),
    ).toEqual({
      nombre: 'Rosa Pérez',
      telefono: '3055550123',
      conQuienPide: true,
      ubicacion: { lat: 1, lng: 2 },
    });
  });

  it('los textos dicen el nombre de pila, en los dos idiomas', () => {
    expect(pila('Rosa Pérez')).toBe('Rosa');
    expect(inicial('rosa pérez')).toBe('R');
    expect(textosParaOtro('es').recogerA('Rosa')).toBe('Recoger a Rosa en');
    expect(textosParaOtro('en').pedirPara('Car', 'Rosa')).toBe('Request Car for Rosa');
    for (const i of ['es', 'en'] as const)
      expect(Object.keys(textosParaOtro(i)).sort()).toEqual(
        Object.keys(textosParaOtro('es')).sort(),
      );
  });
});
