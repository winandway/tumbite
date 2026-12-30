import { describe, expect, it } from 'vitest';
import { distanciaKm } from './catalogo';
import {
  cercaDe,
  horaDeLlegadaCerca,
  leerCerca,
  minutosCerca,
  puntoDePregunta,
  redondearPuntoCerca,
  textosCerca,
} from './cerca';

/** C-CERCA-ANTES-DE-PEDIR: el redondeo que protege al conductor, los minutos honestos y los textos. */
const PLAZA = { lat: 8.6219, lng: -71.6506 };

describe('C-CERCA-ANTES-DE-PEDIR: el punto que sale no es el del conductor', () => {
  it('todo el que está en el mismo cuadro sale en el mismo punto, a menos de 150 metros', () => {
    const base = redondearPuntoCerca(PLAZA);
    // Los que se mueven dentro del cuadro no mueven el dibujo.
    for (const d of [-0.0006, -0.0002, 0.0003, 0.0006])
      expect(redondearPuntoCerca({ lat: base.lat + d, lng: base.lng - d })).toEqual(base);
    for (let i = 0; i < 200; i++) {
      const p = { lat: PLAZA.lat + i * 0.00037, lng: PLAZA.lng - i * 0.00041 };
      expect(distanciaKm(p, redondearPuntoCerca(p))).toBeLessThan(0.15);
    }
  });

  it('el cuadro no se estrecha en ciudades más al norte (Novi, Michigan)', () => {
    const a = redondearPuntoCerca({ lat: 42.4806, lng: -83.4755 });
    // A ochenta metros al este del centro sigue siendo el mismo cuadro.
    expect(redondearPuntoCerca({ lat: a.lat, lng: a.lng + 0.00095 })).toEqual(a);
  });

  it('la app pregunta con su punto a tres decimales, no con el exacto', () => {
    expect(puntoDePregunta({ lat: 8.62194321, lng: -71.65064567 })).toEqual({
      lat: 8.622,
      lng: -71.651,
    });
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: los minutos', () => {
  it('hacia arriba y nunca menos de uno', () => {
    expect(minutosCerca(PLAZA, PLAZA)).toBe(1);
    // Un kilómetro de recta: 1,3 de calle a 25 km/h son 3,12 minutos; se dicen cuatro.
    expect(minutosCerca(PLAZA, { lat: PLAZA.lat + 1 / 111.19, lng: PLAZA.lng })).toBe(4);
  });

  it('la hora de llegada suma la espera y el viaje, con el reloj del país', () => {
    const ahora = new Date(2026, 11, 30, 15, 12);
    const p = { minutos: 2, duracionS: 600 };
    expect(horaDeLlegadaCerca({ ...p, idioma: 'es', pais: 'VE' }, ahora)).toBe('3:24 p. m.');
    expect(horaDeLlegadaCerca({ ...p, idioma: 'en', pais: 'US' }, ahora)).toBe('3:24 PM');
    expect(horaDeLlegadaCerca({ ...p, idioma: 'es', pais: 'ES' }, ahora)).toBe('15:24');
    // Cruza la medianoche.
    expect(
      horaDeLlegadaCerca({ ...p, idioma: 'en', pais: 'US' }, new Date(2026, 11, 30, 23, 55)),
    ).toBe('12:07 AM');
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: lo que llega de la red se comprueba', () => {
  const uno = { abierto: true, cuantos: 2, minutos: 3, puntos: [PLAZA] };
  it('lo apagado, lo roto y lo incompleto valen como «sin datos»', () => {
    for (const x of [null, undefined, 'x', {}, { activo: false }, { activo: true, moto: uno }])
      expect(leerCerca(x)).toBeNull();
  });
  it('«libres» sin minutos cuenta como ninguno, y un punto roto no se dibuja', () => {
    const c = leerCerca({
      activo: true,
      moto: { ...uno, minutos: null },
      carro: { ...uno, puntos: [PLAZA, { lat: 'x' }] },
    });
    expect(c && cercaDe(c, 'moto').cuantos).toBe(0);
    expect(c && cercaDe(c, 'carro').puntos).toEqual([PLAZA]);
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: los textos', () => {
  const es = textosCerca('es');
  const en = textosCerca('en');
  it('singular, plural y género en los dos idiomas', () => {
    expect(es.libres(4, 1)).toEqual(['4 motos y 1 carro', 'libres cerca de ti']);
    expect(es.libres(1, 0)).toEqual(['1 moto', 'libre cerca de ti']);
    expect(es.libresRecogida(1, 'carro')[0]).toBe('1 carro libre');
    expect(es.masCercana(5, 'carro').join('')).toBe('El más cercano llega en unos 5 min');
    expect(es.ninguna('moto')).toBe('Ninguna libre cerca ahora');
    expect(es.avisame('carro')).toBe('Avísame cuando haya un carro');
    // Los minutos son siempre aproximados.
    expect(es.teRecoge(2)).toBe('Te recoge en ~2 min');
    expect(textosCerca('en').teRecoge(2)).toBe('~2 min away');
    expect(es.ver('carro', '$2.80')).toBe('Ver carro · $2.80');
    expect(es.ver('carro', '')).toBe('Ver carro');
    expect(es.llegas('1:05 p. m.')).toBe('Llegas a la 1:05 p. m.');
    expect(es.llegas('3:24 p. m.')).toBe('Llegas a las 3:24 p. m.');
    expect(en.libres(1, 2).join(' ')).toBe('1 moto and 2 cars available near you');
    expect(en.pedir('carro', '$3.20')).toBe('Request car · $3.20');
  });
  it('los minutos se dicen como aproximados: en la portada y en el mapa', () => {
    expect(es.aMinutos(2)).toBe('a unos 2 min');
    expect(en.aMinutos(2)).toContain('about');
    expect(es.masCercana(2, 'moto')[0]).toContain('unos');
    expect(en.masCercana(2, 'moto')[0]).toContain('about');
  });
});
