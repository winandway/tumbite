import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { debeMostrarMapaSinSenal, ENLACE_GOOGLE_MAPS, textosMapaSinSenal } from './logica';

const leer = (r: string) => readFileSync(join(__dirname, '..', r), 'utf8');

/** C-MAPA-SIN-SENAL: la tarjeta del mapa sin conexión de Google Maps en Driver. */
describe('C-MAPA-SIN-SENAL · descargar el mapa de la zona', () => {
  it('sale al conectarse y una sola vez', () => {
    expect(debeMostrarMapaSinSenal({ conectado: true, visto: null })).toBe(true);
    expect(debeMostrarMapaSinSenal({ conectado: false, visto: null })).toBe(false);
    expect(debeMostrarMapaSinSenal({ conectado: true, visto: '1' })).toBe(false);
  });

  it('«Abrir Google Maps» usa el enlace universal, que abre la app si está instalada', () => {
    expect(ENLACE_GOOGLE_MAPS).toBe('https://www.google.com/maps');
  });

  it('los pasos son los de Google Maps, en los dos idiomas, y sin nombres de ciudades', () => {
    const es = textosMapaSinSenal('es');
    const en = textosMapaSinSenal('en');
    expect(es.pasos).toHaveLength(6);
    expect(en.pasos).toHaveLength(es.pasos.length);
    expect(es.pasos.join(' ')).toContain('Mapas sin conexión');
    expect(es.pasos.join(' ')).toContain('Seleccionar tu propio mapa');
    expect(en.pasos.join(' ')).toContain('Offline maps');
    const todo = JSON.stringify([es, en]);
    for (const ciudad of ['Vigía', 'Guayana', 'Caracas', 'Novi', 'Miami', 'Tucaní', 'Ica'])
      expect(todo).not.toContain(ciudad);
  });

  it('la tarjeta va en el inicio al conectarse y también en Ayuda', () => {
    expect(leer('Inicio.tsx')).toContain('<TarjetaMapaSinSenal');
    expect(leer('soporte/AyudaDriver.tsx')).toContain('ayuda-mapa-sin-senal');
  });
});
