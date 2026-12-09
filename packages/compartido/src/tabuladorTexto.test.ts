import { describe, expect, it } from 'vitest';
import { centavosDeTexto, grupoDeZona, leerTabulador, zonaDeGrupo } from './tabuladorTexto';

/** C-TABULADOR-SECTORES: el lector del tabulador (formato del equipo y CSV de una hoja). */
describe('C-TABULADOR-SECTORES · leer el tabulador escrito o pegado', () => {
  it('entiende el formato del equipo, salta el título y saca los centavos', () => {
    const r = leerTabulador(
      'Precios del tabulador de Puerto Ordaz (33 recorridos, salida Alta Vista).\n' +
        'Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50\n' +
        'UD-145 · Zona 4 · San Félix · moto $4,50 · carro $6,50\n',
    );
    expect(r.errores).toEqual([]);
    expect(r.sectores).toEqual([
      {
        nombre: 'Core 8',
        zona: 3,
        rango: '8 a 14 km',
        moto: 500,
        carro: 750,
        lat: null,
        lng: null,
      },
      {
        nombre: 'UD-145',
        zona: 4,
        rango: 'San Félix',
        moto: 450,
        carro: 650,
        lat: null,
        lng: null,
      },
    ]);
  });

  it('entiende un CSV con títulos, punto y coma, coma decimal y el punto opcional', () => {
    const r = leerTabulador(
      'sector;zona;moto;carro;lat;lng\nVilla Asia;1;1,40;2,50;8.28333;-62.72798\n',
    );
    expect(r.sectores[0]).toMatchObject({
      nombre: 'Villa Asia',
      zona: 1,
      moto: 140,
      carro: 250,
      lat: 8.28333,
    });
  });

  it('dice cada línea mala con su número y no repite un sector', () => {
    const r = leerTabulador('a;zona\nCore 8;3;5;7\nCore 8;3;5;7\nMalo;x;1;2\nSin precio · Zona 2');
    expect(r.sectores).toHaveLength(1);
    expect(r.errores.map((e) => e.linea)).toEqual([3, 4, 5]);
  });

  it('precios y zonas: ida y vuelta entre texto y la etiqueta guardada', () => {
    expect(centavosDeTexto('$1,3')).toBe(130);
    expect(centavosDeTexto('2')).toBe(200);
    expect(centavosDeTexto('gratis')).toBeNull();
    expect(zonaDeGrupo(grupoDeZona(3, '8 a 14 km'))).toEqual({ zona: 3, rango: '8 a 14 km' });
    expect(zonaDeGrupo('Vía Mérida')).toEqual({ zona: null, rango: null });
  });
});
